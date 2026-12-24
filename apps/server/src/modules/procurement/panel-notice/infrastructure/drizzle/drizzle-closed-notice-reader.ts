/**
 * @module 책임: 마감 공고 찾기 port를 확장 관측(`app.business_eat_observation`)과 명단 투찰(`core.bid_submission`)이 가리키는 공고의 표시 번호 비교로
 * 구현한다(#1389).
 */
import { sql, type SQL } from "drizzle-orm";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { rowsOf } from "../../../infrastructure/drizzle/drizzle-auction-ledger-reader";
import { bigintValue } from "../../../infrastructure/drizzle/postgres-row-values";
import type { ClosedNoticeReader } from "../../application/closed-notice-reader";

type NoticeRow = Readonly<{ auction_attempt_id: string }>;

/**
 * 표시 번호에 색인이 없어 이 사업장이 닿은 공고를 먼저 좁힌 뒤 번호를 견준다. workspace와 사업장을 함께 걸어, 등록과 workspace의 짝이 어긋난 줄이
 * 생겨도 다른 계정의 관측을 읽지 않는다.
 */
export function closedNoticesQuery(input: Parameters<ClosedNoticeReader["findByBidNo"]>[1]): SQL {
  const since = input.since.toString();
  return sql`
    with touched as materialized (
      select observation.auction_attempt_id
        from app.business_eat_observation observation
       where observation.workspace_id = ${input.workspaceId}::bigint
         and observation.registered_business_id = ${input.registeredBusinessId}::bigint
         and observation.last_observed_at >= ${since}::timestamptz
      union
      select bid.auction_attempt_id
        from core.bid_submission bid
       where bid.supplier_party_id = ${input.supplierPartyId}::bigint
         and bid.opened_at >= ${since}::timestamptz
    )
    select distinct touched.auction_attempt_id::text as auction_attempt_id
      from touched
      join core.auction_revision revision on revision.auction_attempt_id = touched.auction_attempt_id
     where revision.display_bid_no = ${input.bidNo}`;
}

export class DrizzleClosedNoticeReader implements ClosedNoticeReader {
  async findByBidNo(
    snapshot: TransactionHandle,
    input: Parameters<ClosedNoticeReader["findByBidNo"]>[1],
  ): Promise<readonly bigint[]> {
    return (await rowsOf<NoticeRow>(snapshot, closedNoticesQuery(input))).map((row) => bigintValue(row.auction_attempt_id));
  }
}
