/**
 * @module 책임: 학교의 처음 회차부터의 port를 회차 요약(활성 build와 그 뒤에 수집한 공고, ADR 0140)의 기관 범위에서 출발하는 SQL 하나로 구현한다(#1612).
 *
 * 회차 요약의 낙찰값 열(`awarded_bid_rate`)만 읽지 않는다. 그 열은 낙찰 결정이 있는 회차에만 값이 있는데, 결정이 없는 회차도 장부는 하한 위 최저 투찰로 결과를 정한다.
 * 열만 읽으면 `listOrganizationRounds`에서 낙찰값이 있는 회차가 여기서는 비어 보인다. 그래서 결정이 없는 회차는 명단을 읽는다. 결정이 있는 회차는 결정이 가리키는
 * 명단 줄 하나의 금액만 읽는다. 금액을 읽지 않으면 같은 낙찰이 다른 화면과 마지막 자리에서 달라진다(#1604).
 */
import { sql, type SQL } from "drizzle-orm";

import type { RoundSummarySource } from "../../../../../platform/database/round-summary/round-summary-basis";
import { roundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import { readRoundSummarySource } from "../../../../../platform/database/round-summary/round-summary-source";
import { itemPredicate } from "../../../infrastructure/drizzle/analysis-time-series-query";
import {
  awardDecisionOf,
  latestSoloBidLateral,
  soloBidOf,
  validBidColumns,
  type FactRow,
} from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { postgresInstant, type AuctionReadDatabase, type AuctionSnapshotDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { ORG_ROUND_SUMMARY, readActiveMartBuildLineage } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bidRateValue, bigintValue, moneyValue, observedBidRateValue } from "../../../infrastructure/drizzle/postgres-row-values";
import { awardedBidLateral } from "../../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";
import type {
  OrganizationHistoryDecision,
  OrganizationHistoryRoundRead,
  OrganizationRoundHistoryQuery,
  OrganizationRoundHistoryRead,
  OrganizationRoundHistoryReader,
} from "../../application/organization-round-history-reader";
import { publishedRoundsOf } from "./published-round";

type HistoryRow = Pick<
  FactRow,
  "auction_attempt_id" | "opened_at" | "base_amount" | "planned_amount" | "currency" | "floor_rate" | "award_supplier_party_id" | "award_rate"
  | "award_amount" | "lowest_valid_rate" | "lowest_valid_amount" | "solo_bid_code"
> & Readonly<{
  sample_count: number;
  /** 아래 둘은 낙찰 결정이 있는 회차에서 null이다. 그 회차의 명단은 결정이 가리키는 줄 하나만 읽고 훑지 않는다. */
  roster_observed: boolean | null;
  valid_supplier_count: number | null;
}>;

/** 활성 build가 없으면 `source`가 null이고 줄이 없다. */
export function organizationRoundHistoryQuery(query: OrganizationRoundHistoryQuery, source: RoundSummarySource | null): SQL {
  return sql`
    with picked as materialized (
      select round.auction_attempt_id, round.auction_revision_id, round.opened_at, round.base_amount, round.planned_amount, round.currency,
             round.floor_rate, count(*) over ()::int as sample_count
        from ${publishedRoundsOf(roundSummaryRelation(source), query)} round
        -- 품목 거름은 분석 조건·지난 회차와 같은 술어다. 품목은 build에만 적혀 있어 build 번호로 다리표를 찾는다.
        cross join lateral (select ${source?.buildId ?? null}::bigint as build_id, round.auction_attempt_id) summary
       where true ${itemPredicate(query.itemFilter) ?? sql``}
       order by round.opened_at desc, round.auction_attempt_id desc
       limit ${query.limit}
    )
    select picked.auction_attempt_id, picked.opened_at, picked.base_amount::text as base_amount,
           -- 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(domain-and-data). 장부와 같이 모름으로 읽는다.
           nullif(picked.planned_amount, 0)::text as planned_amount, picked.currency, picked.floor_rate::text as floor_rate, picked.sample_count,
           award.supplier_party_id as award_supplier_party_id, award.awarded_rate::text as award_rate, awarded_bid.effective_amount::text as award_amount,
           undecided.roster_observed, undecided.lowest_valid_rate::text as lowest_valid_rate, undecided.lowest_valid_amount::text as lowest_valid_amount,
           undecided.valid_supplier_count, undecided.solo_bid_code
      from picked
      left join core.award_decision award on award.auction_revision_id = picked.auction_revision_id
      ${awardedBidLateral(sql`picked`, sql`award`)}
      -- 낙찰 결정이 있으면 장부의 판정이 명단의 다른 줄을 보지 않는다. 명단을 훑는 회차를 줄여야 회차가 많은 학교도 한 번에 읽는다.
      left join lateral (
        select revision.roster_submission_count is not null as roster_observed, roster.lowest_valid_rate, roster.lowest_valid_amount,
               roster.valid_supplier_count, solo_bid.code as solo_bid_code
          from (select picked.auction_attempt_id, picked.auction_revision_id, picked.opened_at, picked.floor_rate
                 where award.auction_revision_id is null) summary
          join core.auction_revision revision on revision.auction_revision_id = summary.auction_revision_id
          cross join lateral (
            select ${validBidColumns(sql`bid`, sql`summary.floor_rate`)}
              from core.bid_submission bid
             where bid.auction_revision_id = summary.auction_revision_id
               and bid.opened_at = summary.opened_at
          ) roster
          ${latestSoloBidLateral()}
      ) undecided on true
     order by picked.opened_at desc, picked.auction_attempt_id desc`;
}

function decisionOf(row: HistoryRow): OrganizationHistoryDecision {
  const award = awardDecisionOf(row);
  if (award !== null) return { kind: "decided", award };
  if (row.roster_observed === null || row.valid_supplier_count === null) throw new TypeError("낙찰 결정이 없는 회차의 명단 판정 재료가 비어 있다");
  return {
    kind: "undecided",
    rosterObserved: row.roster_observed,
    lowestValidRate: observedBidRateValue(row.lowest_valid_rate),
    lowestValidAmount: moneyValue(row.lowest_valid_amount, row.currency, false),
    validSupplierCount: row.valid_supplier_count,
    soloBid: soloBidOf(row.solo_bid_code),
  };
}

function roundOf(row: HistoryRow): OrganizationHistoryRoundRead {
  const openedAt = postgresInstant(row.opened_at);
  if (openedAt === null) throw new TypeError("학교 회차의 개찰 시각이 비어 있다");
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    openedAt,
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
    floorRate: bidRateValue(row.floor_rate),
    decision: decisionOf(row),
  };
}

function rowsOf<Row>(result: unknown): Row[] {
  return Array.isArray(result) ? result as Row[] : [];
}

async function historyIn(snapshot: AuctionReadDatabase, query: OrganizationRoundHistoryQuery): Promise<OrganizationRoundHistoryRead | null> {
  const exists = rowsOf<{ found: boolean }>(await snapshot.execute(sql`
    select exists(select 1 from core.organization where organization_id = ${query.organizationId}::bigint) as found`));
  if (exists[0]?.found !== true) return null;
  const lineage = await readActiveMartBuildLineage(snapshot, ORG_ROUND_SUMMARY);
  const source = await readRoundSummarySource(snapshot);
  const rows = rowsOf<HistoryRow>(await snapshot.execute(organizationRoundHistoryQuery(query, source)));
  return { rounds: rows.map(roundOf), sampleCount: rows[0]?.sample_count ?? 0, lineage, basis: source };
}

export class DrizzleOrganizationRoundHistoryReader implements OrganizationRoundHistoryReader {
  constructor(private readonly database: AuctionSnapshotDatabase) {}

  /** 계보와 회차를 한 스냅샷에서 읽는다. 문장 사이에 build가 바뀌면 적힌 계보와 회차가 다른 build에서 나온다. */
  async readHistory(query: OrganizationRoundHistoryQuery): Promise<OrganizationRoundHistoryRead | null> {
    return this.database.transaction((snapshot) => historyIn(snapshot, query), { isolationLevel: "repeatable read", accessMode: "read only" });
  }
}
