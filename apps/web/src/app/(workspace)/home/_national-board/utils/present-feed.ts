/**
 * @module 책임: 새 공고와 결과가 섞인 목록의 글 — 묶음의 이름과 처음 보일 줄 수, 한 줄의 값·지역·마감 — 을 정한다. 못 본 값은 지어내지 않고 모른다고 쓴다.
 */
import type { IntakeFeedGroup, IntakeFeedNoticeRow, IntakeFeedResultRow } from '@/api/intake';

import { relativeDay, timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { formatCount, formatValuePercent, formatWon } from '@/shared/lib/number-format';

import type { RegionFilter } from './region-pick';

/** 갈래와 들어온 시각이 묶음 하나를 가리킨다. 같은 시각에 들어온 새 공고와 결과는 다른 묶음이다. */
export function groupKey({ kind, arrivedAt }: Pick<IntakeFeedGroup, 'kind' | 'arrivedAt'>): string {
  return `${kind} ${arrivedAt}`;
}

/** 묶음에서 먼저 보일 줄 수다. 하나만 남으면 단추 대신 그 줄을 마저 보인다. */
function firstRows(count: number, limit: number): number {
  return count === limit + 1 ? count : Math.min(count, limit);
}

export interface FirstRows {
  /** 낮은 창(노트북)과 휴대폰이다. */
  readonly low: number;
  /** 높은 창이다. */
  readonly tall: number;
}

export function firstRowsOf(count: number): FirstRows {
  return { low: firstRows(count, 4), tall: firstRows(count, 6) };
}

/** 한 줄의 지역이다. 이미 고른 만큼은 되풀이하지 않는다 — 시도를 골랐으면 시군구만, 시군구 하나를 골랐으면 쓰지 않는다. */
export function rowRegion(
  { sido, sigungu }: IntakeFeedNoticeRow['region'],
  { sido: pickedSido, sigungus }: RegionFilter
): string | null {
  if (sigungus.length === 1) return null;
  const wide = sido?.label?.trim() ?? null;
  const narrow = sigungu?.label?.trim() ?? null;
  if (narrow === null) return wide ?? '지역 미표시';
  // 세종은 시군구가 `세종시` 하나라 시도를 앞에 붙이면 같은 말이 겹친다.
  if (wide === null || pickedSido !== null || narrow.startsWith(wide)) return narrow;
  return `${wide} ${narrow}`;
}

/** 원 아래 자리는 쓰지 않는다. */
export function baseAmountText({ baseAmount }: Pick<IntakeFeedNoticeRow, 'baseAmount'>): string {
  const [won] = baseAmount?.amount.split('.') ?? [];
  return won === undefined ? '기초금액 모름' : formatWon(won);
}

/** `28일 10:00 마감`이다. */
export function closingText(
  { closesAt }: Pick<IntakeFeedNoticeRow, 'closesAt'>,
  today: string
): string {
  return closesAt === null
    ? '마감 시각 모름'
    : `${relativeDay(kstDayOf(closesAt), today)} ${timeText(closesAt)} 마감`;
}

/** 기초금액 대비 낙찰률이다. */
export function awardedText({
  awardedBidRate
}: Pick<IntakeFeedResultRow, 'awardedBidRate'>): string {
  return awardedBidRate === null ? '낙찰률 모름' : formatValuePercent(awardedBidRate.value);
}

/** 참여한 업체 수다. */
export function entrantsText({ listCount }: Pick<IntakeFeedResultRow, 'listCount'>): string | null {
  return listCount === null ? null : formatCount(listCount, '곳');
}
