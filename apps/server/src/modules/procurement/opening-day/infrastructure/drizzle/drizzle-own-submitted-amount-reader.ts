/**
 * @module 책임: 업체들이 하루에 낸 명단 금액 port를 업체·개찰 시각 색인에서 출발해 활성 회차 요약의 개정본에 붙는 SQL 하나로 구현한다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rowsOf, usableRate, windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bigintValue, moneyValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { OwnSubmittedAmountReader, OwnSubmittedAmountRecord } from "../../application/own-submitted-amount-reader";

type SubmittedAmountRow = Readonly<{
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint;
  effective_amount: string | null;
  currency: string;
}>;

/**
 * 한 업체가 같은 공고에 여러 줄을 냈으면 장부가 고르는 줄(쓸 수 있는 투찰률 가운데 가장 낮은 줄)을 고른다. 다른 줄을 고르면 그림의 내 점과 옆 칸의 넣은
 * 값이 서로 다른 투찰을 가리킨다.
 */
export function ownSubmittedAmountsQuery(input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] }): SQL {
  return sql`
    select distinct on (bid.supplier_party_id, bid.auction_attempt_id)
           bid.auction_attempt_id, bid.supplier_party_id, bid.effective_amount::text as effective_amount, bid.currency
      from core.bid_submission bid
      join mart.org_round_summary summary
        on summary.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
       and summary.auction_attempt_id = bid.auction_attempt_id
       and summary.auction_revision_id = bid.auction_revision_id
     where bid.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
       and ${windowPredicate(sql`bid.opened_at`, input)}
     order by bid.supplier_party_id, bid.auction_attempt_id, (${usableRate(sql`bid`)}) desc, bid.bid_rate, bid.roster_ordinal`;
}

export class DrizzleOwnSubmittedAmountReader implements OwnSubmittedAmountReader {
  async find(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] },
  ): Promise<readonly OwnSubmittedAmountRecord[]> {
    if (input.supplierPartyIds.length === 0) return [];
    return (await rowsOf<SubmittedAmountRow>(snapshot, ownSubmittedAmountsQuery(input))).map((row) => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      supplierPartyId: bigintValue(row.supplier_party_id),
      amount: moneyValue(row.effective_amount, row.currency, false),
    }));
  }
}
