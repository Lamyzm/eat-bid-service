/** @module 책임: 방금 나온 결과 글 — 목록 제목과 건수 문장, 한 줄의 낙찰률·개찰 시각·시도·참여 업체 수 — 을 정한다. 못 본 값은 빼고 지어내지 않는다. */
import type { RecentResultsRead } from '@/api/intake';

import { timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import type { OpeningDay } from './present-openings';

export type ResultWire = RecentResultsRead['recent']['rows'][number];

export function resultKey({ auctionAttemptId }: ResultWire): string {
  return auctionAttemptId;
}

/**
 * 목록 제목이다. 지역은 지금 보이는 줄이 걸린 것이라, 지역을 바꾸는 동안에는 앞 제목과 앞 줄이 함께 남는다. 아직 못 읽었으면 `read`가 null이다. 수는 제목에 붙이지
 * 않고 `countsSentence`가 지도의 수와 함께 말한다.
 */
export function resultsTitle(
  read: RecentResultsRead | null,
  sidos: readonly { readonly id: string; readonly name: string }[]
): string {
  if (read === null || read.asked.sido === null) return '방금 나온 결과';
  const name = sidos.find(({ id }) => id === read.asked.sido)?.name ?? '고른 지역';
  return `${name} 개찰 결과`;
}

/**
 * 옆 지도의 건수와 목록의 건수가 왜 다른지 말하는 문장이다. 제목과 같이 지금 보이는 줄이 걸린 지역의 수다. 아직 못 읽었거나 나온 결과가 없으면 개찰 수만 말한다.
 *
 * `164건 중 14건`이라고 쓰지 않는다. 지도는 개찰 시각이 오늘인 공고를 세고, 결과는 개찰한 날과 상관없이 오늘 처음 들어온 것을 세므로 어제 늦게 개찰한 공고의
 * 결과가 개찰 수보다 많을 수 있다.
 */
export function countsSentence(
  read: RecentResultsRead | null,
  { total, sidos }: Pick<OpeningDay, 'total' | 'sidos'>
): string {
  const sido = read?.asked.sido ?? null;
  const opened = sido === null ? total : (sidos.find(({ id }) => id === sido)?.count ?? 0);
  const arrived = read?.recent.total ?? 0;
  return arrived === 0
    ? `오늘 개찰은 ${formatCount(opened)}이에요`
    : `오늘 개찰은 ${formatCount(opened)}이고, 결과는 ${formatCount(arrived)} 나왔어요`;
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
