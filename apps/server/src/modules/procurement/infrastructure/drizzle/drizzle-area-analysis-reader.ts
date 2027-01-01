/**
 * @module 책임: 심화 분석 port를 활성 회차 요약 revision의 참가제한지역 정확 일치·명단 업체별 최저 투찰·단독입찰 처리 방법·낙찰 결정에
 * 대한 집합 SQL로 구현한다.
 *
 * 회차 사실(하한 위 최저·명단 줄 수·단독입찰·낙찰 결정)은 공고 장부와 같은 `ledgerRoundsCte`가 센다. 지역 회차는 수백~수천이라
 * 단독입찰 처리 방법을 회차마다 lateral로 읽지 않고 `latestSoloBidCte`로 한 번에 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import type {
  AreaAnalysisFactRecord,
  AreaAnalysisReader,
  AreaAnalysisScope,
  AreaOpenAuctionRecord,
  AreaParticipationRecord,
  EligibilityAreaRecord,
  SidoAreaCountRecord,
  SubmittedAreaRecord,
} from "../../application/area-analysis-reader";
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { BidRate, Temporal } from "@eatbid/domain";
import { lowestBidAmount } from "../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";
import {
  latestSoloBidCte,
  ledgerRoundsCte,
  roundFactOf,
  rowsOf,
  usableRate,
  windowPredicate,
  type FactRow,
} from "./drizzle-auction-ledger-reader";
import { postgresInstant } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { areaOpenAuctionsQuery, areaParticipationQuery, areaRoundsCte, sidoAreaCountsQuery } from "./area-explore-queries";
import { ELIGIBILITY_AREA_ROLE, eligibilityAreaCodeCte } from "./eligibility-area-sql";
import { bigintValue, observedLabel } from "./postgres-row-values";

type AreaFactRow = Omit<FactRow, "supplier_party_id"> & Readonly<{
  supplier_party_id: string | bigint | null;
  supplier_label: string | null;
}>;

export function areaAnalysisFactsQuery(scope: AreaAnalysisScope): SQL {
  return sql`
    with ${areaRoundsCte(scope)}, ${latestSoloBidCte(sql`select auction_attempt_id from area_rounds`)},
    ${ledgerRoundsCte(
      sql`area_rounds summary`,
      scope,
      sql`left join latest_solo_bid solo_bid on solo_bid.auction_attempt_id = summary.auction_attempt_id`,
    )}, bidders as (
      -- 명단을 회차마다 한 번 훑어 (revision, 업체)로 묶는다. 업체 표와 내 줄이 같은 묶음을 읽는다.
      select bid.auction_revision_id, bid.supplier_party_id, count(*)::integer as bid_count,
             max(bid.supplier_label) as supplier_label,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)}) as lowest_rate,
             ${lowestBidAmount(sql`bid`, usableRate(sql`bid`))} as lowest_amount,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= rounds.floor_rate) as lowest_valid_rate
        from rounds
        join core.bid_submission bid
          on bid.auction_revision_id = rounds.auction_revision_id
         and bid.opened_at = rounds.opened_at
       group by bid.auction_revision_id, bid.supplier_party_id
    )
    select rounds.auction_attempt_id, bidders.supplier_party_id, bidders.supplier_label,
           rounds.opened_at, rounds.organization_id, rounds.organization_label,
           rounds.display_bid_no, rounds.title, rounds.base_amount::text as base_amount,
           nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency,
           rounds.floor_rate::text as floor_rate, rounds.roster_observed, rounds.bidder_count,
           rounds.lowest_valid_rate::text as lowest_valid_rate, rounds.lowest_valid_amount::text as lowest_valid_amount,
           coalesce(bidders.bid_count, 0) as own_bid_count, bidders.lowest_rate::text as own_lowest_rate,
           bidders.lowest_amount::text as own_lowest_amount,
           bidders.lowest_valid_rate::text as own_lowest_valid_rate,
           rounds.valid_supplier_count, rounds.solo_bid_code,
           rounds.award_supplier_party_id, rounds.award_rate::text as award_rate, rounds.award_amount::text as award_amount
      from rounds
      left join bidders on bidders.auction_revision_id = rounds.auction_revision_id
     order by rounds.opened_at, rounds.auction_attempt_id, bidders.supplier_party_id
  `;
}

/** 업체가 넣은 회차(업체·개찰 시각 색인)에서 출발한다. 지역 회차 전부를 먼저 훑지 않는다. */
export function submittedAreasQuery(
  input: AuctionLedgerWindow & { readonly supplierPartyId: bigint; readonly floorRate: BidRate; readonly limit: number },
): SQL {
  return sql`
    with ${eligibilityAreaCodeCte()}, mine as (
      select distinct own_bid.auction_attempt_id, own_bid.auction_revision_id
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = ${input.supplierPartyId}::bigint
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
    )
    select code.code_value_id, code.code, code.scheme, code.label,
           count(distinct summary.auction_attempt_id)::integer as submitted,
           -- 시도 전체 코드(앞 두 자리 + 000)는 이 체계의 소스 형식 사실이다. 기본 지역 고르기만 이 표시를 읽는다.
           right(code.code, 3) = '000' as sido_wide
      from mine
      join mart.org_round_summary summary
        on summary.auction_attempt_id = mine.auction_attempt_id
       and summary.auction_revision_id = mine.auction_revision_id
       and summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
      join core.auction_revision_code_value link
        on link.auction_revision_id = summary.auction_revision_id
       and link.role = ${ELIGIBILITY_AREA_ROLE}
      join eligibility_area_code code on code.code_value_id = link.code_value_id
     where summary.floor_rate = ${input.floorRate}::numeric
       and summary.quarantine_reason is null
     group by code.code_value_id, code.code, code.scheme, code.label
     -- 넣은 수 많은 순이다. 같은 수면 작은 id로 정해 고르개 순서와 기본 지역이 흔들리지 않는다.
     order by submitted desc, code.code_value_id
     limit ${input.limit}
  `;
}

function areaFactOf(row: AreaFactRow): AreaAnalysisFactRecord {
  // 명단 업체가 없는 회차 줄은 업체 칸만 비어 있다. 회차 칸은 장부 사실과 같은 변환을 쓰고, 업체 칸은 null로 둔다(#445).
  return {
    ...roundFactOf(row),
    supplierPartyId: row.supplier_party_id === null ? null : bigintValue(row.supplier_party_id),
    supplierLabel: observedLabel(row.supplier_label),
  };
}

type OpenRow = Readonly<{
  auction_attempt_id: string | bigint;
  organization_id: string | bigint;
  organization_label: string | null;
  title: string | null;
  display_bid_no: string | null;
  closes_at: Parameters<typeof postgresInstant>[0];
  total_count: number;
}>;

type AreaCodeRow = Readonly<{ code_value_id: string | bigint; code: string; scheme: string; label: string | null }>;

function areaOf(row: AreaCodeRow): EligibilityAreaRecord {
  return { codeValueId: bigintValue(row.code_value_id), code: row.code, scheme: row.scheme, label: observedLabel(row.label) };
}

export class DrizzleAreaAnalysisReader implements AreaAnalysisReader {
  async findArea(snapshot: TransactionHandle, eligibilityAreaId: bigint): Promise<EligibilityAreaRecord | null> {
    const [row] = await rowsOf<AreaCodeRow>(snapshot, sql`
      with ${eligibilityAreaCodeCte()}
      select code_value_id, code, scheme, label from eligibility_area_code where code_value_id = ${eligibilityAreaId}::bigint`);
    return row === undefined ? null : areaOf(row);
  }

  async submittedAreas(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyId: bigint; readonly floorRate: BidRate; readonly limit: number },
  ): Promise<readonly SubmittedAreaRecord[]> {
    const rows = await rowsOf<AreaCodeRow & { submitted: number; sido_wide: boolean }>(snapshot, submittedAreasQuery(input));
    return rows.map((row) => ({ area: areaOf(row), submitted: row.submitted, sidoWide: row.sido_wide }));
  }

  async findFacts(snapshot: TransactionHandle, scope: AreaAnalysisScope): Promise<readonly AreaAnalysisFactRecord[]> {
    return (await rowsOf<AreaFactRow>(snapshot, areaAnalysisFactsQuery(scope))).map(areaFactOf);
  }

  async participation(snapshot: TransactionHandle, scope: AreaAnalysisScope): Promise<AreaParticipationRecord> {
    const [row] = await rowsOf<{ rounds: number; roster_rounds: number; median: number | string | null }>(snapshot, areaParticipationQuery(scope));
    return {
      rounds: row?.rounds ?? 0,
      rosterRounds: row?.roster_rounds ?? 0,
      medianParticipants: row?.median === null || row?.median === undefined ? null : Number(row.median),
    };
  }

  async sidoAreaCounts(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly sidoPrefix: string; readonly floorRate: BidRate },
  ): Promise<readonly SidoAreaCountRecord[]> {
    const rows = await rowsOf<{ code_value_id: string | bigint; rounds: number }>(snapshot, sidoAreaCountsQuery(input));
    return rows.map((row) => ({ codeValueId: bigintValue(row.code_value_id), rounds: row.rounds }));
  }

  async openAuctions(
    snapshot: TransactionHandle,
    input: { readonly eligibilityAreaId: bigint; readonly floorRate: BidRate; readonly asOf: Temporal.Instant; readonly limit: number },
  ): Promise<{ readonly totalCount: number; readonly rows: readonly AreaOpenAuctionRecord[] }> {
    const rows = await rowsOf<OpenRow>(snapshot, areaOpenAuctionsQuery(input));
    return {
      totalCount: rows[0]?.total_count ?? 0,
      rows: rows.map((row) => ({
        auctionAttemptId: bigintValue(row.auction_attempt_id),
        organizationId: bigintValue(row.organization_id),
        organizationLabel: observedLabel(row.organization_label),
        displayBidNo: observedLabel(row.display_bid_no),
        title: observedLabel(row.title),
        closesAt: postgresInstant(row.closes_at),
      })),
    };
  }
}
