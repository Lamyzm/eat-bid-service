/**
 * @module 책임: 학교(구매기관) 상세의 공개 사실 port를 기관 색인 범위 SQL로 구현한다 — 요약과 참가제한지역은 회차 요약의 기관
 * 색인, 자주 넣는 업체는 업체 회차의 기관 색인으로 읽는다(#933). 같은 화면의 지난 공고 목록·내 성적과 공고 수, 낙찰 수가 맞도록 셋 모두
 * build 뒤의 수집까지 읽는다(ADR 0139·0140).
 *
 * 참여 업체 수는 참가제한지역 회차 mart에서 회차 PK로 짚는다 — 심화 분석의 보통 참여와 같은 열이다. 이 mart에는 기관 색인이 없어 기관으로
 * 거르면 build 하나를 통째로 훑는다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { CodeReferenceRecord } from "../../application/auction-reader";
import type {
  OrganizationBiddersRead,
  OrganizationDetailReader,
  OrganizationOpenedRange,
  OrganizationProfileRead,
} from "../../application/organization-detail-reader";
import { roundSummaryRelation, type RoundSummaryRelation } from "../../../../platform/database/round-summary/round-summary-relation";
import { readRoundSummarySource } from "../../../../platform/database/round-summary/round-summary-source";
import type { FirmRoundSource } from "../../shared/firm-round/application/firm-round-source";
import { firmRoundRelation } from "../../shared/firm-round/infrastructure/drizzle/firm-round-relation";
import { readFirmRounds } from "../../shared/firm-round/infrastructure/drizzle/firm-round-source-reader";
import type { AuctionReadDatabase, AuctionSnapshotDatabase } from "./drizzle-auction-reader";
import { windowPredicate } from "./drizzle-auction-ledger-reader";
import { ELIGIBILITY_ROUND } from "./drizzle-award-points-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "./drizzle-mart-build-reader";
import type { AnalysisItemFilter } from "../../application/analysis-time-series-reader";
import { itemPredicate } from "./analysis-time-series-query";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { organizationLabelSql, supplierPartyLabelSql } from "./organization-label-sql";
import { bigintValue, moneyValue, observedLabel } from "./postgres-row-values";

/** 한 기관 공고에 걸린 참가제한지역의 응답 상한이다. 공개 계약 `maxOrganizationProfileAreas`와 같다. */
const MAX_PROFILE_AREAS = 50;

async function rowsOf<Row>(database: AuctionReadDatabase, query: SQL): Promise<Row[]> {
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

const count = (value: string | number): number => Number(value);

/**
 * 창 안 기관 회차다. 격리된 회차와 개찰 시각이 없는 회차는 화면이 읽지 않는다(EAT-199) — 기관 장부와 같은 고르기다. `materialized`라
 * 요약 셈 여럿이 같은 회차 집합을 한 번만 만든다.
 */
function organizationRoundsCte(rounds: RoundSummaryRelation, organizationId: bigint, range: OrganizationOpenedRange): SQL {
  return sql`
    rounds as materialized (
      select summary.auction_attempt_id, summary.auction_revision_id, summary.base_amount, summary.currency
        from ${rounds.rows} summary
       where summary.organization_id = ${organizationId}
         and summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, range)}
    )`;
}

/**
 * 요약 셈이다. 가운데 값은 `percentile_disc(0.5)`(아래쪽 가운데)라 실제 회차 하나의 값이다. 참여 업체 수는 회차마다 지역 줄 하나에서 읽고(한
 * 회차의 지역 줄은 같은 명단이다), 명단을 관측하지 못한 회차(null)와 0은 모름이라 표본에서 뺀다(AGENTS 3). 그 mart에 아직 없는 회차도 같다.
 */
export function organizationSummaryQuery(rounds: RoundSummaryRelation, organizationId: bigint, range: OrganizationOpenedRange): SQL {
  return sql`
    with ${organizationRoundsCte(rounds, organizationId, range)},
    participants as (
      select (select round_row.participant_count
                from mart.eligibility_round round_row
               where round_row.build_id = ${activeMartBuildId(ELIGIBILITY_ROUND)}
                 and round_row.auction_attempt_id = rounds.auction_attempt_id
               order by round_row.eligibility_area_code_value_id
               limit 1) as participant_count
        from rounds
    )
    select (select count(*) from rounds)::integer as auction_count,
           (select percentile_disc(0.5) within group (order by participant_count)
              from participants where participant_count >= 1) as participant_median,
           (select count(*) from participants where participant_count >= 1)::integer as participant_sample,
           (select (percentile_disc(0.5) within group (order by base_amount))::text from rounds) as base_amount_median,
           (select min(currency) from rounds) as currency,
           (select count(*) from rounds where base_amount is not null)::integer as base_amount_sample`;
}

/** 창 안 기관 회차에 걸린 참가제한지역과 그 회차 수다. 회차마다 요약이 고정한 revision의 지역 코드를 읽는다. */
export function organizationAreasQuery(rounds: RoundSummaryRelation, organizationId: bigint, range: OrganizationOpenedRange): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}, ${organizationRoundsCte(rounds, organizationId, range)}
    select code.code_value_id, code.code, code.scheme, code.label, count(distinct rounds.auction_attempt_id)::integer as auction_count
      from rounds
      join core.auction_revision_code_value link
        on link.auction_revision_id = rounds.auction_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
      join eligibility_area_code code on code.code_value_id = link.code_value_id
     group by code.code_value_id, code.code, code.scheme, code.label
     order by auction_count desc, code.code
     limit ${MAX_PROFILE_AREAS}`;
}

/**
 * 자주 넣는 업체다. 업체 회차 mart 한 줄이 (업체, 공고)라 줄 수가 곧 넣은 공고 수다. 낙찰은 그 줄의 결과가 `awarded`(eaT 낙찰 결정이 이 업체)인
 * 것이다. 순서를 먼저 정해 `limit`으로 자른 뒤에만 이름을 찾는다 — 이름 lateral이 잘린 줄에서만 돈다. 업체가 없어도 합계 줄 하나는 남는다.
 */
export function organizationBiddersQuery(
  rounds: FirmRoundSource,
  organizationId: bigint,
  range: OrganizationOpenedRange,
  limit: number,
  items: { readonly filter: AnalysisItemFilter; readonly roundSummaryBuildId: bigint } | null = null,
): SQL {
  // 품목은 업체 회차 mart의 단일 원자 열이 아니라 회차 요약의 품목 다리표로 가른다 — 원자가 여럿인 공고도 잡힌다(#1245). 같은 공고 상세의 지난
  // 회차 목록과 같은 정의다. 회차 요약 build는 계보로 읽은 id를 그대로 받아 계보와 줄이 다른 build를 보지 않는다. 그 build 뒤에 처음 본 공고는
  // 품목 모름이다. 회차 목록도 그렇게 센다.
  const item = items === null ? null : itemPredicate(items.filter);
  // 품목은 공고에 붙으므로 공고마다 한 번만 판정한다. 투찰마다 판정하면 공고 60건에 투찰 1만 2천 건인 기관에서 1초를 넘는다.
  const namedItems = items === null || item === null ? sql`` : sql`
    where bids.auction_attempt_id in (
      select summary.auction_attempt_id
        from (select ${items.roundSummaryBuildId}::bigint as build_id, seen.auction_attempt_id
                from (select distinct bids.auction_attempt_id from bids) seen) summary
       where true ${item}
    )`;
  // 결과 칸이 하한 위아래를 말하지 않는 줄(낙찰 결정 미관측)은 같은 줄의 기초금액 대비 대표 투찰과 그날 하한으로 가른다. 모두가 하한 아래로
  // 넣어 유찰된 공고의 투찰을 "가를 수 없음"으로 뭉개지 않는다.
  const undecided = sql`entries.result in ('not-awarded', 'unknown')`;
  const comparable = sql`entries.bid_base_rate is not null and entries.day_floor_bid_rate is not null`;
  return sql`
    with bids as materialized (
      select entry.supplier_party_id, entry.auction_attempt_id, entry.result, entry.bid_base_rate, entry.day_floor_bid_rate
        from ${firmRoundRelation(rounds).ofOrganization(sql`${organizationId}::bigint`)} entry
       where ${windowPredicate(sql`entry.opened_at`, range)}
    ),
    entries as materialized (
      select bids.* from bids${namedItems}
    ),
    counted as (
      select entries.supplier_party_id, count(*)::integer as bid_count,
             count(*) filter (where entries.result = 'awarded')::integer as won_count,
             -- 결과 칸이 위아래를 말하면(낙찰·하한 위·하한 아래) 그대로 쓴다. 낙찰 결정을 관측하지 못한 줄(유찰·모름)은 같은 줄의
             -- 기초금액 대비 대표 투찰과 그날 하한으로 가르고, 둘 중 하나라도 없을 때만 판정 불가로 센다.
             count(*) filter (where entries.result in ('awarded', 'above-floor')
                                 or (${undecided} and ${comparable} and entries.bid_base_rate >= entries.day_floor_bid_rate))::integer as above_floor_count,
             count(*) filter (where entries.result = 'below-floor'
                                 or (${undecided} and ${comparable} and entries.bid_base_rate < entries.day_floor_bid_rate))::integer as below_floor_count,
             count(*) filter (where ${undecided} and not (${comparable}))::integer as undetermined_count
        from entries
       group by entries.supplier_party_id
    ),
    totals as (
      select (select count(*) from counted)::integer as bidder_count,
             (select count(distinct entries.auction_attempt_id) from entries)::integer as auction_count
    )
    select page.supplier_party_id, page.bid_count, page.won_count,
           page.above_floor_count, page.below_floor_count, page.undetermined_count,
           case when page.supplier_party_id is null then null else ${supplierPartyLabelSql(sql`page.supplier_party_id`)} end as name,
           totals.bidder_count, totals.auction_count
      from totals
      left join lateral (
        select counted.* from counted
         order by counted.bid_count desc, counted.won_count desc, counted.supplier_party_id
         limit ${limit}
      ) page on true
     order by page.bid_count desc nulls last, page.won_count desc, page.supplier_party_id`;
}

type HeadRow = Readonly<{ organization_id: string | bigint; type: string; name: string | null }>;
type SummaryRow = Readonly<{
  auction_count: number | string;
  participant_median: number | string | null;
  participant_sample: number | string;
  base_amount_median: string | null;
  currency: string | null;
  base_amount_sample: number | string;
}>;
type AreaRow = Readonly<{ code_value_id: string | bigint; code: string; scheme: string; label: string | null; auction_count: number | string }>;
type BidderRow = Readonly<{
  supplier_party_id: string | bigint | null;
  bid_count: number | string | null;
  won_count: number | string | null;
  above_floor_count: number | string | null;
  below_floor_count: number | string | null;
  undetermined_count: number | string | null;
  name: string | null;
  bidder_count: number | string;
  auction_count: number | string;
}>;

function areaOf(row: AreaRow): { readonly area: CodeReferenceRecord; readonly auctionCount: number } {
  return {
    area: { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) },
    auctionCount: count(row.auction_count),
  };
}

async function profileIn(
  snapshot: AuctionReadDatabase,
  input: { readonly organizationId: bigint; readonly range: OrganizationOpenedRange },
): Promise<OrganizationProfileRead | null> {
  const [head] = await rowsOf<HeadRow>(snapshot, sql`
    select organization.organization_id, organization.type,
           ${organizationLabelSql(sql`organization.organization_id`)} as name
      from core.organization organization
     where organization.organization_id = ${input.organizationId}`);
  if (head === undefined) return null;
  const roundSummaryLineage = await readActiveMartBuildLineage(snapshot, ORG_ROUND_SUMMARY);
  const eligibilityRoundLineage = await readActiveMartBuildLineage(snapshot, ELIGIBILITY_ROUND);
  const rounds = roundSummaryRelation(await readRoundSummarySource(snapshot));
  const [summary] = await rowsOf<SummaryRow>(snapshot, organizationSummaryQuery(rounds, input.organizationId, input.range));
  const areas = await rowsOf<AreaRow>(snapshot, organizationAreasQuery(rounds, input.organizationId, input.range));
  if (summary === undefined) throw new TypeError("Organization summary query returned no row");
  return {
    head: { organizationId: bigintValue(head.organization_id), name: observedLabel(head.name), type: head.type },
    areas: areas.map(areaOf),
    summary: {
      auctionCount: count(summary.auction_count),
      participantMedian: summary.participant_median === null ? null : count(summary.participant_median),
      participantSampleCount: count(summary.participant_sample),
      baseAmountMedian: summary.base_amount_median === null || summary.currency === null
        ? null
        : moneyValue(summary.base_amount_median, summary.currency, true),
      baseAmountSampleCount: count(summary.base_amount_sample),
    },
    roundSummaryLineage,
    eligibilityRoundLineage,
  };
}

export class DrizzleOrganizationDetailReader implements OrganizationDetailReader {
  constructor(private readonly database: AuctionSnapshotDatabase) {}

  /** 계보, 요약, 참가제한지역을 한 스냅샷에서 읽는다. 문장 사이에 build가 바뀌면 공고 수와 지역별 공고 수가 다른 build에서 나온다. */
  async readProfile(input: { readonly organizationId: bigint; readonly range: OrganizationOpenedRange }): Promise<OrganizationProfileRead | null> {
    return this.database.transaction((snapshot) => profileIn(snapshot, input), { isolationLevel: "repeatable read", accessMode: "read only" });
  }

  async readBidders(input: {
    readonly organizationId: bigint;
    readonly range: OrganizationOpenedRange;
    readonly limit: number;
    readonly itemFilter: AnalysisItemFilter;
    readonly floorSplit: boolean;
  }): Promise<OrganizationBiddersRead | null> {
    const [present] = await rowsOf<{ found: boolean }>(this.database, sql`
      select exists (select 1 from core.organization where organization_id = ${input.organizationId}) as found`);
    if (present?.found !== true) return null;
    const rounds = await readFirmRounds(this.database);
    const filtered = input.itemFilter.kind !== "all";
    const roundSummaryLineage = filtered ? await readActiveMartBuildLineage(this.database, ORG_ROUND_SUMMARY) : undefined;
    const empty = { rounds, bidders: [], bidderCount: 0, auctionCount: 0, ...(filtered ? { roundSummaryLineage: roundSummaryLineage ?? null } : {}) };
    // 품목을 가를 회차 요약 build가 없으면 어느 공고가 그 품목인지 모른다. 거르지 않은 수를 내지 않고 빈 결과로 답한다(AGENTS 3).
    if (rounds === null || (filtered && (roundSummaryLineage ?? null) === null)) return empty;
    const items = filtered && roundSummaryLineage ? { filter: input.itemFilter, roundSummaryBuildId: roundSummaryLineage.buildId } : null;
    const rows = await rowsOf<BidderRow>(
      this.database,
      organizationBiddersQuery(rounds.source, input.organizationId, input.range, input.limit, items),
    );
    const first = rows[0];
    return {
      rounds,
      bidders: rows.flatMap((row) => row.supplier_party_id === null ? [] : [{
        supplierPartyId: bigintValue(row.supplier_party_id),
        name: observedLabel(row.name),
        bidCount: count(row.bid_count ?? 0),
        wonCount: count(row.won_count ?? 0),
        ...(input.floorSplit
          ? { floorSplit: { above: count(row.above_floor_count ?? 0), below: count(row.below_floor_count ?? 0), undetermined: count(row.undetermined_count ?? 0) } }
          : {}),
      }]),
      bidderCount: first === undefined ? 0 : count(first.bidder_count),
      auctionCount: first === undefined ? 0 : count(first.auction_count),
      ...(filtered ? { roundSummaryLineage: roundSummaryLineage ?? null } : {}),
    };
  }
}
