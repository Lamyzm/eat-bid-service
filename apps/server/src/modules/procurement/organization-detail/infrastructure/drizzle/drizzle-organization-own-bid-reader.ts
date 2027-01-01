/**
 * @module 책임: 학교 하나에 업체들이 처음 회차부터 넣은 투찰의 port를 공개된 회차와 그 회차 명단(`core.bid_submission`)을 잇는 SQL 하나로 구현한다(#1612).
 *
 * 그 회차 요약의 개정본 명단에 줄이 있어야 넣은 회차다. 장부(`ledgerFactsSql`의 `own`)와 같은 정의라 같은 공고의 내 값이 두 응답에서 다르지 않다.
 */
import { sql, type SQL } from "drizzle-orm";

import { roundSummaryRelation, type RoundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import { roundSummarySourceOf } from "../../../../../platform/database/round-summary/round-summary-source";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rowsOf, usableRate, type FactRow } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { bigintValue, moneyValue, observedBidRateValue } from "../../../infrastructure/drizzle/postgres-row-values";
import { lowestBidAmount } from "../../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";
import type {
  OrganizationOwnBidFact,
  OrganizationOwnBidQuery,
  OrganizationOwnBidReader,
  OrganizationOwnBidsOfSupplier,
  OrganizationOwnBidsRead,
} from "../../application/organization-own-bid-reader";
import { publishedRoundsOf } from "./published-round";

type OwnBidRow = Pick<FactRow, "supplier_party_id" | "auction_attempt_id" | "base_amount" | "planned_amount" | "currency" | "own_lowest_rate" | "own_lowest_amount"> & Readonly<{
  sample_count: number;
}>;

export function organizationOwnBidsQuery(rounds: RoundSummaryRelation, query: OrganizationOwnBidQuery): SQL {
  return sql`
    with round as materialized (
      select published.auction_attempt_id, published.auction_revision_id, published.opened_at, published.base_amount, published.planned_amount, published.currency
        from ${publishedRoundsOf(rounds, query)} published
    ),
    own as (
      select bid.supplier_party_id, round.auction_attempt_id, round.opened_at, round.base_amount, round.planned_amount, round.currency,
             min(bid.bid_rate) filter (where ${usableRate(sql`bid`)}) as own_lowest_rate,
             ${lowestBidAmount(sql`bid`, usableRate(sql`bid`))} as own_lowest_amount
        from round
        -- 개찰 시각 등호가 연도 파티션을 잘라 낸다.
        join core.bid_submission bid on bid.auction_revision_id = round.auction_revision_id and bid.opened_at = round.opened_at
       where bid.supplier_party_id = any(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[])
       group by bid.supplier_party_id, round.auction_attempt_id, round.opened_at, round.base_amount, round.planned_amount, round.currency
    ),
    ranked as (
      select own.*, count(*) over (partition by own.supplier_party_id)::int as sample_count,
             row_number() over (partition by own.supplier_party_id order by own.opened_at desc, own.auction_attempt_id desc) as pick_order
        from own
    )
    select ranked.supplier_party_id, ranked.auction_attempt_id, ranked.base_amount::text as base_amount,
           -- 예정가격 0은 금액이 아니라 모름이다(domain-and-data).
           nullif(ranked.planned_amount, 0)::text as planned_amount, ranked.currency, ranked.own_lowest_rate::text as own_lowest_rate,
           ranked.own_lowest_amount::text as own_lowest_amount, ranked.sample_count
      from ranked
     where ranked.pick_order <= ${query.limit}
     order by ranked.supplier_party_id, ranked.pick_order`;
}

function factOf(row: OwnBidRow): OrganizationOwnBidFact {
  return {
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    baseAmount: moneyValue(row.base_amount, row.currency, true),
    plannedAmount: moneyValue(row.planned_amount, row.currency, false),
    ownLowestRate: observedBidRateValue(row.own_lowest_rate),
    ownLowestAmount: moneyValue(row.own_lowest_amount, row.currency, false),
  };
}

export class DrizzleOrganizationOwnBidReader implements OrganizationOwnBidReader {
  async readOwnBids(snapshot: TransactionHandle, query: OrganizationOwnBidQuery): Promise<OrganizationOwnBidsRead | null> {
    const [organization] = await rowsOf<{ found: boolean }>(snapshot, sql`
      select exists(select 1 from core.organization where organization_id = ${query.organizationId}::bigint) as found`);
    if (organization?.found !== true) return null;
    const source = await roundSummarySourceOf(snapshot);
    const bySupplier = new Map<bigint, OrganizationOwnBidsOfSupplier & { bids: OrganizationOwnBidFact[] }>();
    if (source === null || query.supplierPartyIds.length === 0) return { roundSummaryBuildId: source?.buildId ?? null, bySupplier };
    for (const row of await rowsOf<OwnBidRow>(snapshot, organizationOwnBidsQuery(roundSummaryRelation(source), query))) {
      const supplierPartyId = bigintValue(row.supplier_party_id);
      const own = bySupplier.get(supplierPartyId) ?? { bids: [], sampleCount: row.sample_count };
      own.bids.push(factOf(row));
      bySupplier.set(supplierPartyId, own);
    }
    return { roundSummaryBuildId: source.buildId, bySupplier };
  }
}
