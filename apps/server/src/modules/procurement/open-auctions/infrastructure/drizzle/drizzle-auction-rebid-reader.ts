/** @module 책임: 재공고 port를 활성 회차 요약의 원본 사슬(`supersedes_attempt_id`)과 그 회차 개정본의 공고번호 읽기 한 문장으로 구현한다. */
import { sql } from "drizzle-orm";

import type { AuctionReadDatabase } from "../../../infrastructure/drizzle/drizzle-auction-reader";
import { activeMartBuildId, ORG_ROUND_SUMMARY } from "../../../infrastructure/drizzle/drizzle-mart-build-reader";
import { bigintValue, observedLabel } from "../../../infrastructure/drizzle/postgres-row-values";
import type { AuctionRebidReader, AuctionRebidRecord } from "../../application/auction-rebid-reader";

interface RebidRow {
  readonly auction_attempt_id: string;
  readonly display_bid_no: string | null;
}

export class DrizzleAuctionRebidReader implements AuctionRebidReader {
  constructor(private readonly database: AuctionReadDatabase) {}

  /**
   * 앞 회차를 기본키로 먼저 찾고, 잇는 회차는 같은 기관 안에서만 찾는다 — (build, 기관, 공고 시각) 색인이 그 기관의 회차로 좁혀 요약 표 전부를
   * 훑지 않는다. 격리된 회차는 화면 조회가 읽지 않는 행이라 빼고(EAT-199), 여럿이면 먼저 공고한 회차다.
   */
  async findRebid(auctionAttemptId: bigint): Promise<AuctionRebidRecord | null> {
    const result = await this.database.execute(sql`
      select next.auction_attempt_id::text as auction_attempt_id, revision.display_bid_no
        from mart.org_round_summary prev
        join mart.org_round_summary next
          on next.build_id = prev.build_id
         and next.organization_id = prev.organization_id
         and next.supersedes_attempt_id = prev.auction_attempt_id
        join core.auction_revision revision on revision.auction_revision_id = next.auction_revision_id
       where prev.build_id = ${activeMartBuildId(ORG_ROUND_SUMMARY)}
         and prev.auction_attempt_id = ${auctionAttemptId}::bigint
         and next.quarantine_reason is null
       order by next.announced_at, next.auction_attempt_id
       limit 1`);
    const row = (Array.isArray(result) ? result[0] : undefined) as RebidRow | undefined;
    if (row === undefined) return null;
    return { auctionAttemptId: bigintValue(row.auction_attempt_id), displayBidNo: observedLabel(row.display_bid_no) };
  }
}
