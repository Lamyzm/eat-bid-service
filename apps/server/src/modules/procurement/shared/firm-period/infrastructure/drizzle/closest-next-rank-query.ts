/** @module 책임: 업체 하나가 바로 다음 순위였던 공고 가운데 낙찰값과 가장 가까웠던 하나를 찾는 문장을 소유한다(ADR 0157·0158). */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { organizationLabelSql } from "../../../../infrastructure/drizzle/organization-label-sql";
import { awardedAmountOfCandidate, candidateIsNextRank, nextRankCandidates, ownAmountOfCandidate, type NextRankScope } from "./next-rank-sql";

export interface ClosestNextRankRow {
  readonly auction_attempt_id: string;
  readonly opened_on: string;
  readonly organization_label: string | null;
  readonly gap_amount: string;
}

/** 낙찰 업체와 같은 금액을 넣은 공고는 값 때문에 밀린 것이 아니라 건너뛴다. 두 금액 가운데 하나라도 모르는 공고도 건너뛴다. */
export const closestNextRankQuery = (scope: NextRankScope): SQL => sql`
  select candidate.auction_attempt_id::text,
         (candidate.opened_at at time zone 'Asia/Seoul')::date::text as opened_on,
         nullif(${organizationLabelSql(sql`candidate.organization_id`)}, '') as organization_label,
         (own.effective_amount - won.effective_amount)::text as gap_amount
    from ${nextRankCandidates(scope)}
   cross join lateral (
     select revision.auction_revision_id
       from core.auction_revision revision
      where revision.auction_attempt_id = candidate.auction_attempt_id
        and ${candidateIsNextRank(scope)}
      order by ${latestRevisionOrder("revision")}
      limit 1
   ) latest
   cross join lateral ${awardedAmountOfCandidate}
   cross join lateral ${ownAmountOfCandidate(scope)}
   where own.effective_amount > won.effective_amount
   order by candidate.rate_gap, candidate.opened_at desc, candidate.auction_attempt_id
   limit 1
`;
