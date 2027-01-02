/** @module 책임: 업체 하나가 바로 다음 순위였던 공고를 낙찰값과 가까운 차례로 늘어놓는 문장을 소유한다(ADR 0163). */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { organizationLabelSql } from "../../../../infrastructure/drizzle/organization-label-sql";
import { awardedAmountOfCandidate, candidateIsNextRank, nextRankCandidates, ownAmountOfCandidate, type NextRankScope } from "./next-rank-sql";

export interface NextRankRow {
  readonly opened_on: string;
  readonly organization_label: string | null;
  readonly title: string | null;
  readonly roster_size: number;
  readonly own_amount: string | null;
  readonly awarded_amount: string | null;
  readonly gap_amount: string | null;
  readonly bid_base_rate: string;
  readonly awarded_bid_rate: string;
}

/** 금액을 모르는 공고와 낙찰 업체와 같은 금액을 넣은 공고도 든다. 세는 수가 합계의 `next_rank_count`와 같아야 한다. */
export const nextRanksQuery = (scope: NextRankScope, limit: number): SQL => sql`
  select (candidate.opened_at at time zone 'Asia/Seoul')::date::text as opened_on,
         nullif(${organizationLabelSql(sql`candidate.organization_id`)}, '') as organization_label,
         nullif(latest.title, '') as title,
         candidate.roster_size,
         own.effective_amount::text as own_amount,
         won.effective_amount::text as awarded_amount,
         (own.effective_amount - won.effective_amount)::text as gap_amount,
         candidate.bid_base_rate::text,
         candidate.awarded_bid_rate::text
    from ${nextRankCandidates(scope)}
   cross join lateral (
     select revision.auction_revision_id, revision.title
       from core.auction_revision revision
      where revision.auction_attempt_id = candidate.auction_attempt_id
        and ${candidateIsNextRank(scope)}
      order by ${latestRevisionOrder("revision")}
      limit 1
   ) latest
    left join lateral ${awardedAmountOfCandidate} on true
   cross join lateral ${ownAmountOfCandidate(scope)}
   order by candidate.rate_gap, candidate.opened_at desc, candidate.auction_attempt_id
   limit ${limit}
`;
