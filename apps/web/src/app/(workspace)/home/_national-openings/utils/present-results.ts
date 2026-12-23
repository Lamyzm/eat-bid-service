/** @module 책임: 방금 나온 결과 글 — 목록 제목, 한 줄의 낙찰률·개찰 시각·시도·참여 업체 수 — 을 정한다. 못 본 값은 빼고 지어내지 않는다. */
import type { RecentResultsRead } from '@/api/intake';

import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

export type ResultWire = RecentResultsRead['recent']['rows'][number];

export function resultKey({ auctionAttemptId }: ResultWire): string {
  return auctionAttemptId;
}

/**
 * 목록 제목이다. 지역은 지금 보이는 줄이 걸린 것이라, 지역을 바꾸는 동안에는 앞 제목과 앞 줄이 함께 남는다. 아직 못 읽었으면 `read`가 null이다. 지금까지 나온
 * 결과 수는 쓰지 않는다 — 옆 지도가 같은 지역에 오늘 개찰할 공고 수를 쓰고 있어 어느 것이 맞는지 헷갈린다.
 */
export function resultsTitle(
  read: RecentResultsRead | null,
  sidos: readonly { readonly id: string; readonly name: string }[]
): string {
  if (read === null || read.asked.sido === null) return '방금 나온 결과';
  const name = sidos.find(({ id }) => id === read.asked.sido)?.name ?? '고른 지역';
  return `${name} 개찰 결과`;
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
