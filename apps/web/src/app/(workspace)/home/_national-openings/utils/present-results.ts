/** @module 책임: 방금 나온 결과 글 — 목록 제목과 건수 문장, 한 줄의 낙찰률·개찰 시각·시도·참여 업체 수 — 을 정한다. 못 본 값은 빼고 지어내지 않는다. */
import type { RecentResultsRead } from '@/api/intake';

import { relativeDay, timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import type { OpeningDay, SidoCount } from './present-openings';

export type ResultWire = RecentResultsRead['recent']['rows'][number];

export function resultKey({ auctionAttemptId }: ResultWire): string {
  return auctionAttemptId;
}

type SidoName = Pick<SidoCount, 'id' | 'name'>;

/** 어제 개찰한 공고의 결과만 들어온 지역은 오늘 개찰 목록에 이름이 없다. */
function sidoName(sido: string, sidos: readonly SidoName[]): string {
  return sidos.find(({ id }) => id === sido)?.name ?? '고른 지역';
}

/** 목록 제목이다. 전국이면 `sido`가 null이다. 수는 제목에 붙이지 않고 `countsSentence`가 지도의 수와 함께 말한다. */
export function resultsTitle(sido: string | null, sidos: readonly SidoName[]): string {
  return sido === null ? '방금 나온 결과' : `${sidoName(sido, sidos)} 개찰 결과`;
}

/**
 * 옆 지도의 건수와 목록의 건수를 함께 말하는 문장이다. `arrived`는 나온 결과 수이고, 아직 못 읽었으면 null이라 개찰 수만 말한다.
 *
 * `164건 중 14건`이라고도, `결과는 14건`이라고만도 쓰지 않는다. 둘 다 오늘 개찰한 공고 가운데 센 수로 읽힌다. 지도는 개찰 시각이 오늘인 공고를 세고, 결과는
 * 개찰한 날과 상관없이 오늘 처음 들어온 것을 세므로 어제 늦게 개찰한 공고의 결과가 들어 개찰 수보다 많을 수 있다.
 */
export function countsSentence(
  { sido, arrived }: { readonly sido: string | null; readonly arrived: number | null },
  { total, sidos }: Pick<OpeningDay, 'total' | 'sidos'>
): string {
  const count = sido === null ? total : (sidos.find(({ id }) => id === sido)?.count ?? 0);
  const opened = `${sido === null ? '' : `${sidoName(sido, sidos)} `}오늘 개찰은 ${formatCount(count)}`;
  if (arrived === null) return `${opened}이에요`;
  return arrived === 0
    ? `${opened}, 아직 나온 결과가 없어요`
    : `${opened}, 오늘 나온 결과는 ${formatCount(arrived)}이에요`;
}

/** 기초금액 대비 낙찰률이다. */
export function awardedText({ awardedBidRate }: ResultWire): string {
  return awardedBidRate === null ? '낙찰률 모름' : formatValuePercent(awardedBidRate.value);
}

/** 개찰 시각이다. 오늘 개찰한 공고가 아니면 날을 앞에 붙인다: `22일 17:00`. */
function openedText(openedAt: string, today: string): string {
  const day = kstDayOf(openedAt);
  const time = timeText(openedAt);
  return day === today ? time : `${relativeDay(day, today)} ${time}`;
}

/** `09:00`, `전남광주`, `참여 167곳`이다. */
export function resultDetails(
  { openedAt, region, listCount }: ResultWire,
  today: string
): readonly string[] {
  return [
    openedAt === null ? null : openedText(openedAt, today),
    region.sido?.label ?? '지역 모름',
    listCount === null ? null : `참여 ${formatCount(listCount, '곳')}`
  ].filter((part) => part !== null);
}
