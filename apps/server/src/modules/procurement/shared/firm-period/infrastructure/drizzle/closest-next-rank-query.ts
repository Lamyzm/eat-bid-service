/**
 * @module 책임: 업체 하나가 바로 다음 순위였던 공고 가운데 낙찰값과 가장 가까웠던 하나를 찾는 문장을 소유한다(ADR 0157·0158).
 *
 * `바로 다음 순위`의 뜻은 12달 합계를 센 dataplane `mart/firm_period.py`의 `next_rank`와 같다. 다르면 합계에는 있는 공고가 여기에는 없다. 낙찰값
 * 이상인 하한 통과 투찰 가운데 가장 낮은 값이고, 같은 값을 넣은 업체가 여럿이면 모두 든다.
 */
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import type { KstDate } from "../../../../domain/kst-day";
import { organizationLabelSql } from "../../../../infrastructure/drizzle/organization-label-sql";

export interface ClosestNextRankRow {
  readonly auction_attempt_id: string;
  readonly opened_on: string;
  readonly organization_label: string | null;
  readonly gap_amount: string;
}

export interface ClosestNextRankScope {
  readonly buildId: bigint;
  readonly supplierPartyId: bigint;
  readonly fromKst: KstDate;
  readonly throughKst: KstDate;
}

/**
 * 가까움은 기초금액 대비 비율로 견준다. 금액으로 견주면 기초금액이 작은 공고가 늘 이기고, 업체의 공고 전부를 명단까지 읽어야 답이 나온다. 비율로는 가까운
 * 순서로 하나씩 보다가 처음 맞는 공고에서 멈춘다. 낙찰 업체와 같은 금액을 넣은 공고는 값 때문에 밀린 것이 아니라 건너뛴다.
 *
 * 후보를 정렬한 부분 질의로 두어야 계획이 그 차례를 알고 한 건에서 멈춘다. `with`로 빼면 후보 전부의 명단을 읽은 뒤 다시 정렬한다.
 *
 * 공고 하나의 참여 업체는 (build, 기관, 개찰 시각) 색인으로 찾는다. 공고 번호만으로 찾으면 build 하나를 모두 훑는다. 금액은 그 공고의 마지막 개정본
 * 명단에서 읽고, 둘 가운데 하나라도 모르는 공고는 건너뛴다.
 */
export const closestNextRankQuery = (scope: ClosestNextRankScope): SQL => sql`
  select candidate.auction_attempt_id::text,
         (candidate.opened_at at time zone 'Asia/Seoul')::date::text as opened_on,
         nullif(${organizationLabelSql(sql`candidate.organization_id`)}, '') as organization_label,
         (own.effective_amount - won.effective_amount)::text as gap_amount
    from (
      select entry.auction_attempt_id, entry.organization_id, entry.opened_at, entry.bid_base_rate,
             entry.bid_base_rate - entry.awarded_bid_rate as rate_gap
        from mart.firm_round_entry entry
       where entry.build_id = ${scope.buildId}::bigint
         and entry.supplier_party_id = ${scope.supplierPartyId}::bigint
         and entry.opened_at >= ${scope.fromKst}::date::timestamp at time zone 'Asia/Seoul'
         and entry.opened_at < (${scope.throughKst}::date + 1)::timestamp at time zone 'Asia/Seoul'
         and entry.result = 'above-floor'
         and entry.bid_base_rate >= entry.awarded_bid_rate
       order by rate_gap, entry.opened_at desc, entry.auction_attempt_id
    ) candidate
   cross join lateral (
     select revision.auction_revision_id
       from core.auction_revision revision
      where revision.auction_attempt_id = candidate.auction_attempt_id
        and not exists (
          select 1
            from mart.firm_round_entry other
           where other.build_id = ${scope.buildId}::bigint
             and other.organization_id = candidate.organization_id
             and other.opened_at = candidate.opened_at
             and other.auction_attempt_id = candidate.auction_attempt_id
             and other.result = 'above-floor'
             and other.bid_base_rate >= other.awarded_bid_rate
             and other.bid_base_rate < candidate.bid_base_rate
        )
      order by ${latestRevisionOrder("revision")}
      limit 1
   ) latest
   cross join lateral (
     select submission.effective_amount
       from core.award_decision award
       join core.bid_submission submission
         on submission.auction_revision_id = award.auction_revision_id
        and submission.opened_at = candidate.opened_at
        and submission.roster_ordinal = award.awarded_roster_ordinal
      where award.auction_revision_id = latest.auction_revision_id
        and submission.currency = 'KRW'
      limit 1
   ) won
   cross join lateral (
     select min(submission.effective_amount) as effective_amount
       from core.bid_submission submission
      where submission.auction_revision_id = latest.auction_revision_id
        and submission.opened_at = candidate.opened_at
        and submission.supplier_party_id = ${scope.supplierPartyId}::bigint
        and submission.currency = 'KRW'
   ) own
   where own.effective_amount > won.effective_amount
   order by candidate.rate_gap, candidate.opened_at desc, candidate.auction_attempt_id
   limit 1
`;
