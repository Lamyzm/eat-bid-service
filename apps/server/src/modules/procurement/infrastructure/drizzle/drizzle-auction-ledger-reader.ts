/**
 * @module 책임: 공고 장부 port를 활성 회차 요약·명단 투찰률·학습 맞춤 켜짐 이력에 대한 집합 SQL로 구현한다.
 *
 * 사업장별과 기관별은 회차를 고르는 FROM 조각만 다르고, 회차 하나의 사실(하한 위 최저·명단 줄 수)과 업체 하나의 사실(최저 투찰)은
 * 같은 SQL이 센다. 회차 사실은 업체와 곱하기 전에 한 번만 센다 — 기관별 장부는 회차 × 사업장이라 곱한 뒤 세면 같은 명단을 사업장
 * 수만큼 다시 읽는다.
 */
import { sql, type SQL } from "drizzle-orm";
import type { Temporal } from "@eatbid/domain";

import type {
  AuctionLedgerFactRecord,
  AuctionLedgerReader,
  AuctionLedgerWindow,
  LearnedPickEnablementInterval,
} from "../../application/auction-ledger-reader";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../platform/database/unit-of-work";
import { postgresInstant, type AuctionReadDatabase } from "./drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "./drizzle-mart-build-reader";
import { organizationLabelSql } from "./organization-label-sql";
import { bidRateValue, bigintValue, moneyValue, observedBidRateValue, observedLabel } from "./postgres-row-values";

type PostgresTimestamp = Parameters<typeof postgresInstant>[0];

type FactRow = Readonly<{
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
}>;

type EnablementRow = Readonly<{
  supplier_party_id: string | bigint;
  enabled_at: PostgresTimestamp;
  disabled_at: PostgresTimestamp;
}>;

/** 쓸 수 있는 투찰률이다. 원천 사정률은 음수·수천도 관측되며(ADR 0053) 그런 줄은 값으로 세지 않는다. 복기와 같은 경계다. */
function usableRate(bid: SQL): SQL {
  return sql`${bid}.bid_rate > 0 and ${bid}.bid_rate < 200`;
}

function windowPredicate(column: SQL, window: AuctionLedgerWindow): SQL {
  return sql`${column} >= ${window.openedFrom.toString()}::timestamptz and ${column} < ${window.openedBefore.toString()}::timestamptz`;
}

/**
 * 고른 회차(`summary` 별칭의 FROM 조각)를 업체 목록과 곱해 장부 사실 줄로 만든다. 회차 CTE는 `materialized`다 — 인라인되면 기관
 * 이름과 명단 집계가 곱한 뒤 줄마다 다시 돈다. 업체 투찰도 회차마다 명단을 한 번만 훑어 (revision, 업체)로 묶는다 — 업체마다
 * lateral로 세면 기관별 장부가 같은 명단을 사업장 수만큼 다시 읽는다.
 *
 * 명단은 개찰 시각 등호로 붙인다. 회차 CTE가 개찰 시각 없는 회차를 이미 뺐으므로 `is not distinct from`과 답이 같고, 등호여야
 * 연도 파티션을 실행 중에 잘라 낸다.
 */
function ledgerFactsSql(selectedRounds: SQL, window: AuctionLedgerWindow, supplierPartyIds: readonly bigint[]): SQL {
  const parties = sql`${bigintArrayLiteral(supplierPartyIds)}::bigint[]`;
  return sql`
    with rounds as materialized (
      select summary.auction_attempt_id, summary.auction_revision_id, summary.opened_at, summary.organization_id,
             ${organizationLabelSql(sql`summary.organization_id`)} as organization_label,
             revision.display_bid_no, revision.title,
             summary.base_amount, summary.planned_amount, summary.currency, summary.floor_rate,
             -- 명단 블록을 관측하지 못한 revision은 줄 수가 null이다. 0곳과 모름을 가른다.
             revision.roster_submission_count is not null as roster_observed,
             roster.bidder_count, roster.lowest_valid_rate
        from ${selectedRounds}
        join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
        cross join lateral (
          select count(*)::integer as bidder_count,
                 -- 낙찰자는 개찰 1순위(RNK)가 아니라 하한 이상 투찰 중 가장 낮은 투찰이다. 투찰률 축에서 나눗셈 없이 가린다.
                 min(bid.bid_rate) filter (where ${usableRate(sql`bid`)} and bid.bid_rate >= summary.floor_rate) as lowest_valid_rate
            from core.bid_submission bid
           where bid.auction_revision_id = summary.auction_revision_id
             and bid.opened_at = summary.opened_at
        ) roster
       where summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         -- 격리된 회차는 화면이 읽지 않는다(EAT-199). 개찰 시각이 없는 회차는 결과가 없다.
         and summary.quarantine_reason is null
         and summary.opened_at is not null
         and ${windowPredicate(sql`summary.opened_at`, window)}
    ), own as (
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
           own.lowest_valid_rate::text as own_lowest_valid_rate
      from rounds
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
}): SQL {
  const selected = sql`(
      select * from mart.org_round_summary by_organization
       where by_organization.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and by_organization.organization_id = ${input.organizationId}::bigint
    ) summary`;
  return ledgerFactsSql(selected, input, input.supplierPartyIds);
}

const count = (value: number | string) => Number(value);

function instant(value: PostgresTimestamp, column: string): Temporal.Instant {
  const parsed = postgresInstant(value);
  if (parsed === null) throw new TypeError(`공고 장부 ${column}이 비어 있다`);
  return parsed;
}

function factOf(row: FactRow): AuctionLedgerFactRecord {
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    supplierPartyId: bigintValue(row.supplier_party_id),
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
  };
}

async function rowsOf<Row>(snapshot: TransactionHandle, query: SQL): Promise<Row[]> {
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
    return (await rowsOf<FactRow>(snapshot, auctionLedgerBySupplierQuery(input))).map(factOf);
  }

  async findByOrganization(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly organizationId: bigint; readonly supplierPartyIds: readonly bigint[] },
  ): Promise<readonly AuctionLedgerFactRecord[]> {
    if (input.supplierPartyIds.length === 0) return [];
    return (await rowsOf<FactRow>(snapshot, auctionLedgerByOrganizationQuery(input))).map(factOf);
  }

  async organizationExists(snapshot: TransactionHandle, organizationId: bigint): Promise<boolean> {
    const rows = await rowsOf<{ present: number }>(snapshot, sql`
      select 1 as present from core.organization where organization_id = ${organizationId}::bigint limit 1`);
    return rows.length > 0;
  }

  async listEnablements(snapshot: TransactionHandle, workspaceId: bigint): Promise<readonly LearnedPickEnablementInterval[]> {
    const rows = await rowsOf<EnablementRow>(snapshot, sql`
      select enablement.supplier_party_id, enablement.enabled_at, enablement.disabled_at
        from app.learned_pick_enablement enablement
       where enablement.workspace_id = ${workspaceId}::bigint
       order by enablement.enabled_at, enablement.learned_pick_enablement_id`);
    return rows.map((row) => ({
      supplierPartyId: bigintValue(row.supplier_party_id),
      enabledAt: instant(row.enabled_at, "enabled_at"),
      disabledAt: postgresInstant(row.disabled_at),
    }));
  }
}
