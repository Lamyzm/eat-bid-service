/** @module 책임: 방금 나온 결과 한 줄의 글 — 학교, 낙찰률, 개찰 시각·시도·참여 업체 수 — 을 정한다. 못 본 값은 빼고 지어내지 않는다. */
import type { RecentResultsRead } from '@/api/intake';

import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

export type ResultWire = RecentResultsRead['recent']['rows'][number];

export function resultKey({ auctionAttemptId }: ResultWire): string {
  return auctionAttemptId;
}

/** 기초금액 대비 낙찰률이다. */
export function awardedText({ awardedBidRate }: ResultWire): string {
  return awardedBidRate === null ? '낙찰률 모름' : formatValuePercent(awardedBidRate.value);
}

/** `09:00`, `전남광주`, `참여 167곳`이다. */
export function resultDetails({ openedAt, region, listCount }: ResultWire): readonly string[] {
  return [
    openedAt === null ? null : timeText(openedAt),
    region.sido?.label ?? '지역 모름',
    listCount === null ? null : `참여 ${formatCount(listCount, '곳')}`
  ].filter((part) => part !== null);
}
