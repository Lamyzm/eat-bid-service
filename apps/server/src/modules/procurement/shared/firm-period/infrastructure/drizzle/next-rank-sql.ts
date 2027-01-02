/**
 * @module 책임: 업체 하나가 바로 다음 순위였던 공고를 고르고 그 공고의 두 금액을 읽는 SQL 조각을 소유한다(ADR 0157). 가장 가까웠던 하나를 찾는 문장과
 * 모두 늘어놓는 문장이 함께 쓴다.
 *
 * `바로 다음 순위`의 뜻은 12달 합계를 센 dataplane `mart/firm_period.py`의 `next_rank`와 같다. 다르면 합계에는 있는 공고가 여기에는 없다. 낙찰값
 * 이상인 하한 통과 투찰 가운데 가장 낮은 값이고, 같은 값을 넣은 업체가 여럿이면 모두 든다.
 */
import { sql, type SQL } from "drizzle-orm";

import type { KstDate } from "../../../../domain/kst-day";

export interface NextRankScope {
  readonly buildId: bigint;
  readonly supplierPartyId: bigint;
  readonly fromKst: KstDate;
  readonly throughKst: KstDate;
}

/**
 * 낙찰값 이상으로 넣은 하한 위 투찰을 낙찰값과 가까운 차례로 늘어놓은 것이다. `candidate` 별칭으로 쓴다.
 *
 * 가까움은 기초금액 대비 비율로 견준다. 금액으로 견주면 기초금액이 작은 공고가 늘 이기고, 업체의 공고 전부를 명단까지 읽어야 답이 나온다. 후보를 정렬한
 * 부분 질의로 두어야 계획이 그 차례를 알고 필요한 만큼에서 멈춘다. `with`로 빼면 후보 전부의 명단을 읽은 뒤 다시 정렬한다.
 */
export const nextRankCandidates = (scope: NextRankScope): SQL => sql`(
      select entry.auction_attempt_id, entry.organization_id, entry.opened_at, entry.roster_size, entry.bid_base_rate, entry.awarded_bid_rate,
             entry.bid_base_rate - entry.awarded_bid_rate as rate_gap
        from mart.firm_round_entry entry
       where entry.build_id = ${scope.buildId}::bigint
         and entry.supplier_party_id = ${scope.supplierPartyId}::bigint
         and entry.opened_at >= ${scope.fromKst}::date::timestamp at time zone 'Asia/Seoul'
         and entry.opened_at < (${scope.throughKst}::date + 1)::timestamp at time zone 'Asia/Seoul'
         and entry.result = 'above-floor'
         and entry.bid_base_rate >= entry.awarded_bid_rate
       order by rate_gap, entry.opened_at desc, entry.auction_attempt_id
    ) candidate`;

/** 후보보다 낙찰값에 가까운 업체가 없다. 공고 하나의 참여 업체는 (build, 기관, 개찰 시각) 색인으로 찾는다. 공고 번호만으로 찾으면 build 하나를 모두 훑는다. */
export const candidateIsNextRank = (scope: Pick<NextRankScope, "buildId">): SQL => sql`not exists (
          select 1
            from mart.firm_round_entry other
           where other.build_id = ${scope.buildId}::bigint
             and other.organization_id = candidate.organization_id
             and other.opened_at = candidate.opened_at
             and other.auction_attempt_id = candidate.auction_attempt_id
             and other.result = 'above-floor'
             and other.bid_base_rate >= other.awarded_bid_rate
             and other.bid_base_rate < candidate.bid_base_rate
        )`;

/** 그 공고의 마지막 개정본(`latest`) 명단에서 읽은 낙찰 금액이다. */
export const awardedAmountOfCandidate = sql`(
     select submission.effective_amount
       from core.award_decision award
       join core.bid_submission submission
         on submission.auction_revision_id = award.auction_revision_id
        and submission.opened_at = candidate.opened_at
        and submission.roster_ordinal = award.awarded_roster_ordinal
      where award.auction_revision_id = latest.auction_revision_id
        and submission.currency = 'KRW'
      limit 1
   ) won`;

/** 같은 명단에서 읽은 이 업체의 금액이다. 여러 번 넣었으면 가장 낮은 값이고, 모르면 null인 한 줄이다. */
export const ownAmountOfCandidate = (scope: Pick<NextRankScope, "supplierPartyId">): SQL => sql`(
     select min(submission.effective_amount) as effective_amount
       from core.bid_submission submission
      where submission.auction_revision_id = latest.auction_revision_id
        and submission.opened_at = candidate.opened_at
        and submission.supplier_party_id = ${scope.supplierPartyId}::bigint
        and submission.currency = 'KRW'
   ) own`;
