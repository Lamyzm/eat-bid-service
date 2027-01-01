/**
 * @module 책임: 업체들이 하루에 낸 명단 줄 port를 업체·개찰 시각 색인에서 출발해 회차 요약의 개정본과 낙찰 줄에 붙는 SQL 하나로 구현한다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { AuctionLedgerWindow } from "../../../application/auction-ledger-reader";
import { roundSummaryOf, type RoundSummaryRelation } from "../../../../../platform/database/round-summary/round-summary-relation";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rowsOf, usableRate, windowPredicate } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { bigintValue, moneyValue } from "../../../infrastructure/drizzle/postgres-row-values";
import { lowestBidOrder } from "../../../shared/roster-amount/infrastructure/drizzle/roster-amount-sql";
import type { OwnSubmissionReader, OwnSubmissionRecord } from "../../application/own-submission-reader";

type SubmissionRow = Readonly<{
  auction_attempt_id: string | bigint;
  supplier_party_id: string | bigint;
  effective_amount: string | null;
  rank: number | null;
  awarded_amount: string | null;
  currency: string;
}>;

/**
 * 한 업체가 같은 공고에 여러 줄을 냈으면 장부가 고르는 줄(쓸 수 있는 투찰률 가운데 가장 낮은 줄)을 고른다. 다른 줄을 고르면 그림의 내 점과 옆 칸의 넣은
 * 값이 서로 다른 투찰을 가리킨다. 낙찰 금액도 명단 줄의 `effective_amount`에서 읽는다 — 낙찰 결정 표의 금액과 넣은 금액의 열이 다르면 원 차이가 0인
 * 낙찰이 0으로 보이지 않을 수 있다.
 */
export function ownSubmissionsQuery(rounds: RoundSummaryRelation, input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] }): SQL {
  return sql`
    select distinct on (bid.supplier_party_id, bid.auction_attempt_id)
           bid.auction_attempt_id, bid.supplier_party_id, bid.effective_amount::text as effective_amount, bid.rank, bid.currency,
           winner.effective_amount::text as awarded_amount
      from core.bid_submission bid
      cross join ${rounds.at(sql`bid.auction_attempt_id`, (round) => sql`${round}.auction_revision_id = bid.auction_revision_id`)} summary
      left join core.award_decision award on award.auction_revision_id = bid.auction_revision_id
      left join core.bid_submission winner
        on winner.auction_revision_id = award.auction_revision_id
       and winner.opened_at = bid.opened_at
       and winner.roster_ordinal = award.awarded_roster_ordinal
     where bid.supplier_party_id = any(${bigintArrayLiteral(input.supplierPartyIds)}::bigint[])
       and ${windowPredicate(sql`bid.opened_at`, input)}
     order by bid.supplier_party_id, bid.auction_attempt_id, (${usableRate(sql`bid`)}) desc, ${lowestBidOrder(sql`bid`)}, bid.roster_ordinal`;
}

export class DrizzleOwnSubmissionReader implements OwnSubmissionReader {
  async find(
    snapshot: TransactionHandle,
    input: AuctionLedgerWindow & { readonly supplierPartyIds: readonly bigint[] },
  ): Promise<readonly OwnSubmissionRecord[]> {
    const rounds = await roundSummaryOf(snapshot);
    if (rounds === null || input.supplierPartyIds.length === 0) return [];
    return (await rowsOf<SubmissionRow>(snapshot, ownSubmissionsQuery(rounds, input))).map((row) => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      supplierPartyId: bigintValue(row.supplier_party_id),
      amount: moneyValue(row.effective_amount, row.currency, false),
      rank: row.rank,
      awardedAmount: moneyValue(row.awarded_amount, row.currency, false),
    }));
  }
}
