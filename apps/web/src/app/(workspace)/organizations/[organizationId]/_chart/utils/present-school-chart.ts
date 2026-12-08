/**
 * @module 책임: 학교의 공고 묶음과 고른 사업장을 투찰률 그래프(#306)의 학교 꼴 입력(공고 하나 = 점 하나)으로 옮긴다.
 *
 * 하한선을 모르는 공고는 점을 놓을 자리(하한선 위·아래)를 정할 수 없어 그래프에 넣지 않는다. 그래서 그래프 머리의 `공고 N건`은
 * 그래프에 놓인 점의 수이고, 화면 머리의 공고 수(장부 전체)보다 작을 수 있다.
 */
import type { Temporal } from '@eatbid/domain';

import { shownRate } from '@/entities/auction-ledger/utils/ledger-result';
import type { RateChartInput } from '@/entities/rate-chart/utils/present-rate-chart';
import type { BaseRelativeRate, RateNotice } from '@/entities/rate-chart/utils/rate-values';

import type { SchoolAuction } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-auctions';

const rate = (value: string): BaseRelativeRate => ({
  value: shownRate(value),
  unit: 'percentage-points'
});

function noticeOf(auction: SchoolAuction, businessId: string, label: string): RateNotice | null {
  const { row } = auction;
  if (row.floor === null) return null;
  const own = auction.byBusiness.get(businessId)?.own ?? null;
  const winning = row.outcome.state === 'awarded' ? row.outcome.winning : null;
  return {
    id: auction.auctionId,
    closedOn: auction.openedOn,
    label,
    floor: rate(row.floor.rate.value),
    winning: winning === null ? null : rate(winning.rate.value),
    mine: own?.value ? rate(own.value.rate.value) : null,
    mineWon: own?.won ?? false
  };
}

export function presentSchoolChart(
  auctions: readonly SchoolAuction[],
  months: readonly Temporal.PlainYearMonth[],
  businessId: string,
  schoolName: string
): RateChartInput {
  return {
    form: 'notice-points',
    months,
    // 그래프는 날짜 순서로 점을 놓으므로 줄 순서는 상관없지만, 값 표가 개찰일 순서로 읽히게 오래된 것부터 넘긴다.
    notices: auctions
      .toReversed()
      .flatMap((auction) => noticeOf(auction, businessId, schoolName) ?? []),
    recordStart: null,
    noticeRowLabel: '공고'
  };
}
