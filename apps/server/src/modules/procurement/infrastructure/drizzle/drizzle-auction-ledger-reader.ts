/**
 * @module 책임: 공고 장부 port를 활성 회차 요약·명단 투찰률·단독입찰 처리 방법·낙찰 결정·계정 이용권 기간에 대한 집합 SQL로
 * 구현한다.
 *
 * 사업장별과 기관별은 회차를 고르는 FROM 조각만 다르고, 회차 하나의 사실(하한 위 최저·명단 줄 수)과 업체 하나의 사실(최저 투찰)은
 * 같은 SQL이 센다. 회차 사실은 업체와 곱하기 전에 한 번만 센다 — 기관별 장부는 회차 × 사업장이라 곱한 뒤 세면 같은 명단을 사업장
 * 수만큼 다시 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import type {
  AccountPassPeriod,
  AuctionLedgerFactRecord,
  AuctionLedgerReader,
  AuctionLedgerWindow,
} from "../../application/auction-ledger-reader";
import type { LearnedFirmDesignationPeriod } from "../../domain/learned-firm-history";
import { latestRevisionOrder } from "../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { organizationLabelSql, supplierPartyLabelSql } from "./organization-label-sql";
import { eligibilityAreaCodeCte, eligibilityAreasLateral } from "./eligibility-area-sql";
import {
  bidRateValue,
  bigintValue,
  eligibilityAreaRecords,
  moneyValue,
  observedBidRateValue,
  observedLabel,
  type EligibilityAreaJson,
} from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

export type FactRow = Readonly<{
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint;
  opened_at: PostgresTimestamp;
  organization_id: string | bigint;
  organization_label: string | null;
  display_bid_no: string | null;
  title: string | null;
  base_amount: string;
  planned_amount: string | null;
  currency: string;
  floor_rate: string | null;
  roster_observed: boolean;
  bidder_count: number | string;
  lowest_valid_rate: string | null;
  own_bid_count: number | string;
  own_lowest_rate: string | null;
  own_lowest_valid_rate: string | null;
  valid_supplier_count: number | string;
  solo_bid_code: string | null;
  award_supplier_party_id: string | bigint | null;
  award_rate: string | null;
  winner_party_id: string | bigint | null;
  winner_label: string | null;
  /** 장부 경로만 고른다. 심화 분석 질의에는 없다. */
  roster_row_count?: number | string;
  source_roster_size?: number | string;
  /** 사업장 지역을 물을 때만 고른다. */
  eligibility_areas?: readonly EligibilityAreaJson[] | null;
}>;

/** 단독입찰 처리 방법 체계다. 코드 뜻은 원천이 함께 준 라벨(`단독입찰 허용함`/`단독입찰 허용안함`)로 확인했다(docs/audit-source census). */
const SOLO_BID_SCHEME = "eat:solo-bid-method";
const SOLO_BID_ALLOWED = "001";
const SOLO_BID_NOT_ALLOWED = "002";

type PassPeriodRow = Readonly<{
  starts_at: PostgresTimestamp;
  ends_at: PostgresTimestamp;
}>;

type DesignationPeriodRow = Readonly<{
  supplier_party_id: string | bigint;
  designated_at: PostgresTimestamp;
  ended_at: PostgresTimestamp | null;
}>;

/** 쓸 수 있는 투찰률이다. 원천 사정률은 음수·수천도 관측되며(ADR 0053) 그런 줄은 값으로 세지 않는다. 복기와 같은 경계다. */
export function usableRate(bid: SQL): SQL {
  return sql`${bid}.bid_rate > 0 and ${bid}.bid_rate < 200`;
}

export function windowPredicate(column: SQL, window: AuctionLedgerWindow): SQL {
  return sql`${column} >= ${window.openedFrom.toString()}::timestamptz and ${column} < ${window.openedBefore.toString()}::timestamptz`;
}

/**
 * 단독입찰 처리 방법을 회차마다 lateral로 읽는 조각이다. 회차가 적은 경로(사업장별·기관별)에 쓴다. 회차가 수백을 넘는 경로는
 * 같은 규칙을 집합으로 읽는 `latestSoloBidCte`를 쓴다 — `auction_attempt_id` 색인이 없어 lateral 한 번이 표를 훑는다.
 */
function latestSoloBidLateral(): SQL {
  return sql`
        -- 단독입찰 처리 방법은 상세 해석의 코드라 명단 revision이 아니라 같은 공고의 최신 상세 해석에서 읽는다(맞춤 시장 목록과
        -- 같은 계보). 관측한 revision이 없으면 null이고 장부는 그것을 모름으로 판정한다.
        left join lateral (
          select solo_value.code
            from core.auction_revision detail
            join core.auction_revision_code_value solo_role
              on solo_role.auction_revision_id = detail.auction_revision_id
             and solo_role.role = 'solo_bid_method'
            join core.code_value solo_value on solo_value.code_value_id = solo_role.code_value_id
            join core.code_scheme solo_scheme
              on solo_scheme.code_scheme_id = solo_value.code_scheme_id
             and solo_scheme.namespace = ${SOLO_BID_SCHEME}
           where detail.auction_attempt_id = summary.auction_attempt_id
           order by ${latestRevisionOrder("detail")}
           limit 1
        ) solo_bid on true
  `;
}

/**
 * `latestSoloBidLateral`과 같은 규칙(같은 공고의 최신 상세 해석)을 고른 회차 전체에 한 번에 읽는 CTE다. 이름은 `latest_solo_bid`이고
 * `ledgerRoundsCte`에는 `left join latest_solo_bid solo_bid on ...`으로 붙인다. 회차마다 lateral로 읽으면 회차 하나가 상세 revision
 * 표를 한 번씩 훑는다(복원본 김해 6달 759회차 52초 → 집합 2초).
 */
export function latestSoloBidCte(selectedAttempts: SQL): SQL {
  return sql`
    latest_solo_bid as materialized (
      select distinct on (detail.auction_attempt_id) detail.auction_attempt_id, solo_value.code
        from core.auction_revision detail
        join core.auction_revision_code_value solo_role
          on solo_role.auction_revision_id = detail.auction_revision_id
         and solo_role.role = 'solo_bid_method'
        join core.code_value solo_value on solo_value.code_value_id = solo_role.code_value_id
        join core.code_scheme solo_scheme
          on solo_scheme.code_scheme_id = solo_value.code_scheme_id
         and solo_scheme.namespace = ${SOLO_BID_SCHEME}
       where detail.auction_attempt_id in (${selectedAttempts})
       order by detail.auction_attempt_id, ${latestRevisionOrder("detail")}
    )`;
}

/**
 * 낙찰 업체 후보를 고르는 lateral이다. 관측된 낙찰 결정이 먼저이고, 없으면 하한 위 최저를 낸 업체다. 그 값을 둘 이상이 냈으면 eaT
 * 추첨을 관측하지 못하므로 null이다 — 업체 id 최소·최대가 같을 때만 하나로 본다. 결과 판정(유찰·판정 불가)은 장부 규칙이 한다.
 */
function winnerLateral(withWinner: boolean): { readonly join: SQL; readonly columns: SQL } {
  if (!withWinner) return { join: sql``, columns: sql`null::bigint as winner_party_id, null::text as winner_label` };
  return {
    join: sql`
        left join lateral (
          select coalesce(award.supplier_party_id,
                          case when min(lowest.supplier_party_id) = max(lowest.supplier_party_id)
                               then min(lowest.supplier_party_id) end) as supplier_party_id
            from core.bid_submission lowest
           where lowest.auction_revision_id = summary.auction_revision_id
             and lowest.opened_at = summary.opened_at
             and ${usableRate(sql`lowest`)}
             and lowest.bid_rate = roster.lowest_valid_rate
        ) winner on true`,
    columns: sql`winner.supplier_party_id as winner_party_id, ${supplierPartyLabelSql(sql`winner.supplier_party_id`)} as winner_label`,
  };
}

/**
 * 고른 회차(`summary` 별칭의 FROM 조각)를 업체 목록과 곱해 장부 사실 줄로 만든다. 회차 CTE는 `materialized`다 — 인라인되면 기관
 * 이름과 명단 집계가 곱한 뒤 줄마다 다시 돈다. 업체 투찰도 회차마다 명단을 한 번만 훑어 (revision, 업체)로 묶는다 — 업체마다
 * lateral로 세면 기관별 장부가 같은 명단을 사업장 수만큼 다시 읽는다.
 *
 * 명단은 개찰 시각 등호로 붙인다. 회차 CTE가 개찰 시각 없는 회차를 이미 뺐으므로 `is not distinct from`과 답이 같고, 등호여야
 * 연도 파티션을 실행 중에 잘라 낸다.
 */
export function ledgerRoundsCte(
  selectedRounds: SQL,
  window: AuctionLedgerWindow,
  soloJoin: SQL,
  withWinner = false,
): SQL {
  const winner = winnerLateral(withWinner);
  return sql`
    rounds as materialized (
      select summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, summary.organization_id,
             ${organizationLabelSql(sql`summary.organization_id`)} as organization_label,
             revision.display_bid_no, revision.title,
             summary.base_amount, summary.planned_amount, summary.currency, summary.floor_rate,
             -- 명단 블록을 관측하지 못한 revision은 줄 수가 null이다. 0곳과 모름을 가른다.
             revision.roster_submission_count is not null as roster_observed,
             roster.bidder_count, roster.lowest_valid_rate, roster.valid_supplier_count,
             -- 원천이 말한 명단 크기다. 명단 줄이 0행인데 이 값이 있으면 명단을 받지 못한 공고다(PDR-0021, #733). 0은 모름이다.
             coalesce(revision.source_roster_size, 0) as source_roster_size,
             solo_bid.code as solo_bid_code,
             award.supplier_party_id as award_supplier_party_id, award.awarded_rate as award_rate,
             ${winner.columns}
        from ${selectedRounds}
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
        cross join lateral (
          select count(*)::integer as bidder_count,
                 -- 낙찰자는 개찰 1순위(RNK)가 아니라 하한 이상 투찰 중 가장 낮은 투찰이다. 투찰률 축에서 나눗셈 없이 가린다.
                 min(bid.bid_rate) filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= summary.floor_rate) as lowest_valid_rate,
                 -- 단독입찰 판정은 줄이 아니라 업체 수로 한다. 한 업체가 두 줄을 내도 혼자 들어온 공고다.
                 count(distinct bid.supplier_party_id)
                   filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= summary.floor_rate)::integer as valid_supplier_count
            from core.bid_submission bid
           where bid.auction_revision_id = summary.auction_revision_id
             and bid.opened_at = summary.opened_at
        ) roster
        ${soloJoin}
        -- eaT가 이 명단 revision에 낸 낙찰 결정이다(revision마다 하나, unique). 명단 화면과 같은 연결이다.
        left join core.award_decision award on award.auction_revision_id = summary.auction_revision_id
        ${winner.join}
       where summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         -- 격리된 회차는 화면이 읽지 않는다(EAT-199). 개찰 시각이 없는 회차는 결과가 없다.
         and summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, window)}
    )`;
}

function ledgerFactsSql(
  selectedRounds: SQL,
  window: AuctionLedgerWindow,
  supplierPartyIds: readonly bigint[],
  withWinner = false,
  withEligibilityAreas = false,
): SQL {
  const parties = sql`${bigintArrayLiteral(supplierPartyIds)}::bigint[]`;
  // 참가제한지역은 업체와 곱하기 전 회차마다 한 번 읽는다. 학교 화면의 회차는 지난 12달 수십 건이라 lateral로 충분하다.
  const areaCte = withEligibilityAreas ? sql`${eligibilityAreaCodeCte()}, ` : sql``;
  const areaJoin = withEligibilityAreas ? eligibilityAreasLateral(sql`rounds.auction_revision_id`, "round_area") : sql``;
  const areaColumn = withEligibilityAreas ? sql`round_area.areas` : sql`null::json`;
  return sql`
    with ${areaCte}${ledgerRoundsCte(selectedRounds, window, latestSoloBidLateral(), withWinner)}, own as (
      select bid.auction_revision_id, bid.supplier_party_id, count(*)::integer as bid_count,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)}) as lowest_rate,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= rounds.floor_rate) as lowest_valid_rate
        from rounds
        join core.bid_submission bid
          on bid.auction_revision_id = rounds.auction_revision_id
         and bid.opened_at = rounds.opened_at
       where bid.supplier_party_id = any(${parties})
       group by bid.auction_revision_id, bid.supplier_party_id
    )
    select rounds.auction_attempt_id, party.supplier_party_id, rounds.opened_at, rounds.organization_id, rounds.organization_label,
           rounds.display_bid_no, rounds.title, rounds.base_amount::text as base_amount,
           -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(domain-and-data). 모름으로 읽는다.
           nullif(rounds.planned_amount, 0)::text as planned_amount, rounds.currency,
           rounds.floor_rate::text as floor_rate, rounds.roster_observed, rounds.bidder_count,
           rounds.lowest_valid_rate::text as lowest_valid_rate,
           coalesce(own.bid_count, 0) as own_bid_count, own.lowest_rate::text as own_lowest_rate,
           own.lowest_valid_rate::text as own_lowest_valid_rate,
           rounds.valid_supplier_count, rounds.solo_bid_code,
           rounds.award_supplier_party_id, rounds.award_rate::text as award_rate,
           rounds.winner_party_id, rounds.winner_label,
           rounds.bidder_count as roster_row_count, rounds.source_roster_size,
           ${areaColumn} as eligibility_areas
      from rounds
      ${areaJoin}
      cross join unnest(${parties}) as party(supplier_party_id)
      left join own
        on own.auction_revision_id = rounds.auction_revision_id
       and own.supplier_party_id = party.supplier_party_id
     order by rounds.opened_at, rounds.auction_attempt_id, party.supplier_party_id
  `;
}

/**
 * 업체의 투찰(업체·개찰 시각 색인)에서 출발해 활성 요약의 그 revision에 붙인다. 요약을 먼저 훑으면 전국 회차를 읽는다. 투찰이 그
 * 요약 revision 명단에 있어야 그 업체의 공고다 — 복기와 같은 정의라 같은 달을 두 화면이 다르게 세지 않는다.
 */
export function auctionLedgerBySupplierQuery(input: AuctionLedgerWindow & { readonly supplierPartyId: bigint }): SQL {
  const selected = sql`(
      select distinct own_bid.auction_attempt_id, own_bid.auction_revision_id
        from core.bid_submission own_bid
       where own_bid.supplier_party_id = ${input.supplierPartyId}::bigint
         and ${windowPredicate(sql`own_bid.opened_at`, input)}
    ) mine
    join mart.org_round_summary summary
      on summary.auction_attempt_id = mine.auction_attempt_id
     and summary.auction_revision_id = mine.auction_revision_id`;
  return ledgerFactsSql(selected, input, [input.supplierPartyId]);
}

/** 기관의 회차는 (build, 기관) 색인으로 고른다. 업체가 넣지 않은 회차도 싣는다 — 학교 화면은 안 넣은 공고도 센다. */
export function auctionLedgerByOrganizationQuery(input: AuctionLedgerWindow & {
  readonly organizationId: bigint;
  readonly supplierPartyIds: readonly bigint[];
  readonly withWinner: boolean;
  readonly withEligibilityAreas?: boolean;
}): SQL {
  const selected = sql`(
      select * from mart.org_round_summary by_organization
       where by_organization.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and by_organization.organization_id = ${input.organizationId}::bigint
    ) summary`;
  return ledgerFactsSql(selected, input, input.supplierPartyIds, input.withWinner, input.withEligibilityAreas ?? false);
}

const count = (value: number | string) => Number(value);

function instant(value: PostgresTimestamp, column: string): Temporal.Instant {
  const parsed = postgresInstant(value);
  if (parsed === null) throw new TypeError(`공고 장부 ${column}이 비어 있다`);
  return parsed;
}

export function factOf(row: FactRow, withWinner = false, withEligibilityAreas = false): AuctionLedgerFactRecord {
  return {
    ...roundFactOf(row, withWinner),
    supplierPartyId: bigintValue(row.supplier_party_id),
    ...(row.roster_row_count === undefined || row.source_roster_size === undefined
      ? {}
      : { rosterSource: { rowCount: count(row.roster_row_count), sourceSize: count(row.source_roster_size) } }),
    ...(withEligibilityAreas ? { eligibilityAreas: eligibilityAreaRecords(row.eligibility_areas ?? null) } : {}),
  };
}

/**
 * 업체 칸을 뺀 회차 사실이다. 심화 분석은 명단이 없는 회차도 줄로 내므로 업체 id가 없을 수 있다 — 그 칸을 가짜 id로 채우지 않고 여기서
 * 회차 칸만 만든다(#445: "0"을 채워 넘기면 양의 bigint 검사가 던져 화면 전체가 503이 됐다).
 */
export function roundFactOf(
  row: Omit<FactRow, "supplier_party_id">,
  withWinner = false,
): Omit<AuctionLedgerFactRecord, "supplierPartyId"> {
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    openedAt: instant(row.opened_at, "opened_at"),
    organizationId: bigintValue(row.organization_id),
    organizationLabel: observedLabel(row.organization_label),
    displayBidNo: observedLabel(row.display_bid_no),
    title: observedLabel(row.title),
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
    floorRate: bidRateValue(row.floor_rate),
    rosterObserved: row.roster_observed,
    bidderCount: count(row.bidder_count),
    lowestValidRate: observedBidRateValue(row.lowest_valid_rate),
    ownBidCount: count(row.own_bid_count),
    ownLowestRate: observedBidRateValue(row.own_lowest_rate),
    ownLowestValidRate: observedBidRateValue(row.own_lowest_valid_rate),
    validSupplierCount: count(row.valid_supplier_count),
    soloBid: soloBidOf(row.solo_bid_code),
    awardDecision: awardDecisionOf(row),
    ...(withWinner ? { winnerParty: winnerPartyOf(row) } : {}),
  };
}

function winnerPartyOf(row: Omit<FactRow, "supplier_party_id">): AuctionLedgerFactRecord["winnerParty"] {
  if (row.winner_party_id === null) return null;
  return { supplierPartyId: bigintValue(row.winner_party_id), label: observedLabel(row.winner_label) };
}

/** 체계 밖 코드가 오면 모름으로 읽는다. 새 코드의 뜻을 허용함·허용안함 어느 쪽으로도 추측하지 않는다(AGENTS 3). */
function soloBidOf(code: string | null): AuctionLedgerFactRecord["soloBid"] {
  if (code === SOLO_BID_ALLOWED) return "allowed";
  if (code === SOLO_BID_NOT_ALLOWED) return "not-allowed";
  return null;
}

function awardDecisionOf(row: Omit<FactRow, "supplier_party_id">): AuctionLedgerFactRecord["awardDecision"] {
  const rate = observedBidRateValue(row.award_rate);
  if (row.award_supplier_party_id === null || rate === null) return null;
  return { supplierPartyId: bigintValue(row.award_supplier_party_id), awardedRate: rate };
}

export async function rowsOf<Row>(snapshot: TransactionHandle, query: SQL): Promise<Row[]> {
  const database = transactionDatabase(snapshot) as AuctionReadDatabase;
  const result = await database.execute(query);
  return Array.isArray(result) ? result as Row[] : [];
}

export class DrizzleAuctionLedgerReader implements AuctionLedgerReader {
  async activeRoundSummaryBuildId(snapshot: TransactionHandle): Promise<bigint | null> {
    const [row] = await rowsOf<{ build_id: string | bigint | null }>(snapshot, sql`select ${activeMartBuildId(ORG_ROUND_SUMMARY)} as build_id`);
    return row?.build_id === null || row?.build_id === undefined ? null : bigintValue(row.build_id);
  }

  async findBySupplier(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyId: bigint },
  ): Promise<readonly AuctionLedgerFactRecord[]> {
    return (await rowsOf<FactRow>(snapshot, auctionLedgerBySupplierQuery(input))).map((row) => factOf(row));
  }

  async findByOrganization(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & {
      readonly organizationId: bigint;
      readonly supplierPartyIds: readonly bigint[];
      readonly withWinner: boolean;
      readonly withEligibilityAreas?: boolean;
    },
  ): Promise<readonly AuctionLedgerFactRecord[]> {
    if (input.supplierPartyIds.length === 0) return [];
    return (await rowsOf<FactRow>(snapshot, auctionLedgerByOrganizationQuery(input)))
      .map((row) => factOf(row, input.withWinner, input.withEligibilityAreas ?? false));
  }

  async organizationExists(snapshot: TransactionHandle, organizationId: bigint): Promise<boolean> {
    const rows = await rowsOf<{ present: number }>(snapshot, sql`
      select 1 as present from core.organization where organization_id = ${organizationId}::bigint limit 1`);
    return rows.length > 0;
  }

  async listPassPeriods(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly AccountPassPeriod[]> {
    // 판정 규칙은 값 판정(`drizzle-account-pass-store.ts`)과 같다: 취소 안 됨, 반열림 `[시작, 끝)`. 비운 줄은 여기서 거른다.
    const rows = await rowsOf<PassPeriodRow>(snapshot, sql`
      select pass.starts_at, pass.ends_at
        from app.account_pass pass
       where pass.workspace_id = ${workspaceId}::bigint
         and pass.canceled_at is null
         and pass.starts_at < pass.ends_at
       order by pass.starts_at, pass.account_pass_id`);
    return rows.map((row) => ({
      startsAt: instant(row.starts_at, "starts_at"),
      endsAt: instant(row.ends_at, "ends_at"),
    }));
  }

  async listDesignationPeriods(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly LearnedFirmDesignationPeriod[]> {
    const rows = await rowsOf<DesignationPeriodRow>(snapshot, sql`
      select designation.supplier_party_id, designation.designated_at, designation.ended_at
        from app.learned_pick_designation designation
       where designation.workspace_id = ${workspaceId}::bigint
       order by designation.designated_at, designation.learned_pick_designation_id`);
    return rows.map((row) => ({
      supplierPartyId: bigintValue(row.supplier_party_id),
      startsAt: instant(row.designated_at, "designated_at"),
      endsAt: row.ended_at === null ? null : instant(row.ended_at, "ended_at"),
    }));
  }
}
