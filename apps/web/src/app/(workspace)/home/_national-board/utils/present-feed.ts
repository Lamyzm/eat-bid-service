/**
 * @module 책임: 새 공고와 결과가 섞인 목록의 글 — 묶음의 이름과 처음 보일 줄 수, 한 줄의 값·지역·마감 — 을 정한다. 못 본 값은 지어내지 않고 모른다고 쓴다.
 */
import type { IntakeFeedGroup, IntakeFeedNoticeRow, IntakeFeedResultRow } from '@/api/intake';

import { dateText, relativeDay, timeText } from '@/app/(workspace)/home/_utils/kst-text';
import { kstDayOf } from '@/app/(workspace)/home/_utils/national-days';
import { kstDateDays } from '@/shared/lib/instant-clock';
import { formatCount, formatValuePercent, formatWon } from '@/shared/lib/number-format';

import { placeName } from './present-regions';
import type { RegionFilter } from './region-pick';

/** 줄의 날짜 글이 견줄 날이다. */
export interface FeedDays {
  /** 이 목록의 소식이 들어온 날이다. 오늘 들어온 소식이 없으면 지난 날이다. */
  readonly listedDay: string;
  readonly today: string;
}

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

/** 앞에서부터 처음 보일 줄을 세어, `rows`줄이 찰 때까지의 묶음 수다. 모두 합쳐도 모자라면 전부다. */
export function groupsToFill(
  groups: readonly Pick<IntakeFeedGroup, 'count'>[],
  rows: number
): number {
  let filled = 0;
  for (const [index, { count }] of groups.entries()) {
    filled += firstRowsOf(count).tall;
    if (filled >= rows) return index + 1;
  }
  return groups.length;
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
  return wide === null || pickedSido !== null ? narrow : placeName(wide, narrow);
}

/** 원 아래 자리는 쓰지 않는다. */
export function baseAmountText({ baseAmount }: Pick<IntakeFeedNoticeRow, 'baseAmount'>): string {
  const [won] = baseAmount?.amount.split('.') ?? [];
  return won === undefined ? '기초금액 모름' : formatWon(won);
}

/** 마감일이다. 다음 달로 넘어가면 달까지 쓴다. `5일`만 쓰면 지난 날로 읽힌다. */
function closingDayName(day: string, today: string): string {
  const isSoon = kstDateDays(day) - kstDateDays(today) <= 1;
  const isThisMonth = day.slice(0, 7) === today.slice(0, 7);
  return isSoon || isThisMonth ? relativeDay(day, today) : dateText(day);
}

/** `내일 10:00 마감`, `28일 10:00 마감`, `1월 5일 10:00 마감`이다. */
export function closingText(
  { closesAt }: Pick<IntakeFeedNoticeRow, 'closesAt'>,
  today: string
): string {
  return closesAt === null
    ? '마감 시각 모름'
    : `${closingDayName(kstDayOf(closesAt), today)} ${timeText(closesAt)} 마감`;
}

/** 목록의 날보다 앞서 개찰한 공고의 개찰일이다: `12월 23일 개찰`. 그날 개찰했거나 시각을 모르면 쓰지 않는다. */
export function pastOpeningText(
  { openedAt }: Pick<IntakeFeedResultRow, 'openedAt'>,
  listedDay: string
): string | null {
  if (openedAt === null) return null;
  const day = kstDayOf(openedAt);
  return day < listedDay ? `${dateText(day)} 개찰` : null;
}

/** 기초금액 대비 낙찰률이다. */
export function awardedText({
  awardedBidRate
}: Pick<IntakeFeedResultRow, 'awardedBidRate'>): string {
  return awardedBidRate === null ? '낙찰률 모름' : formatValuePercent(awardedBidRate.value);
}

/** 참여한 업체 수다. */
export function entrantsText({ listCount }: Pick<IntakeFeedResultRow, 'listCount'>): string | null {
  return listCount === null ? null : `${formatCount(listCount, '곳')} 참여`;
}
