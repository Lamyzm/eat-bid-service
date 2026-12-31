/** @module 책임: 공고마다 최신 개정본의 마감 시각을 읽는 SQL을 소유한다(#1546). */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";

/** 마감 시각을 관측하지 못한 공고는 행이 없다. */
export function homeClosingsQuery(auctionAttemptIds: readonly bigint[]): SQL {
  return sql`
    select asked.auction_attempt_id::text as auction_attempt_id, latest.deadline_at
      from unnest(${bigintArrayLiteral(auctionAttemptIds)}::bigint[]) asked(auction_attempt_id)
      cross join lateral (
        select revision.deadline_at
          from core.auction_revision revision
         where revision.auction_attempt_id = asked.auction_attempt_id
         order by ${latestRevisionOrder("revision")}
         limit 1
      ) latest
     where latest.deadline_at is not null`;
}
