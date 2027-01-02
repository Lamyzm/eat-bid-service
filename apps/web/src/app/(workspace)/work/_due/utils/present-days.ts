/** @module 책임: 마감일마다의 건수를 날짜 단추와 접힌 칸의 막대로 옮긴다. 마감하는 공고가 하나도 없는 날은 자리를 차지하지 않는다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { monthDay, nearName, shortDay } from '@/app/(workspace)/work/_utils/day-text';

/** 접힌 칸에 서는 날의 수이고, 펼친 칸의 폭에 한 번에 서는 단추 수다. */
const FACE_DAYS = 4;

type Days = OpenAuctionFacets['closingDays'];

export interface DueDay {
  readonly day: string;
  /** `오늘`, `내일`, `월요일` */
  readonly name: string;
  /** `12월 30일` */
  readonly date: string;
  readonly count: number;
}

export interface FaceDay {
  readonly day: string;
  /** `30일`. 달이 바뀐 날도 날만 적는다. */
  readonly date: string;
  readonly count: number;
  /** 보이는 날 가운데 가장 많은 날을 1로 본 높이다. */
  readonly ratio: number;
}

const countsOf = (days: Days): ReadonlyMap<string, number> =>
  new Map(days.map(({ day, count }) => [day, count]));

/**
 * 거름이 없을 때 마감하는 공고가 있는 날이다. 지금 거름의 건수로 날을 고르면 조건을 바꿀 때마다 단추가 옆으로 움직인다. 오늘과 고른 날은 공고가 없어도 남긴다.
 */
function shownDays(counts: Days, open: Days, today: string, picked: string | null): string[] {
  const last = [...counts.map(({ day }) => day), picked ?? today].reduce(
    (far, day) => (day > far ? day : far),
    today
  );
  const days = [
    ...new Set([today, ...(picked === null ? [] : [picked]), ...open.map(({ day }) => day)])
  ]
    .filter((day) => day >= today)
    .toSorted();
  return days.slice(0, Math.max(FACE_DAYS, days.findLastIndex((day) => day <= last) + 1));
}

export function dueDays(
  counts: Days,
  open: Days,
  { today, picked }: { readonly today: string; readonly picked: string | null }
): readonly DueDay[] {
  const byDay = countsOf(counts);
  return shownDays(counts, open, today, picked).map((day) => ({
    day,
    name: nearName(day, today),
    date: monthDay(day),
    count: byDay.get(day) ?? 0
  }));
}

/** 접힌 칸은 보이는 날끼리만 견준다. 뒤에 아주 많은 날이 있어도 눈앞의 막대가 납작해지지 않는다. */
export function faceDays(counts: Days, open: Days, today: string): readonly FaceDay[] {
  const byDay = countsOf(counts);
  const days = shownDays(counts, open, today, null).slice(0, FACE_DAYS);
  const most = Math.max(1, ...days.map((day) => byDay.get(day) ?? 0));
  return days.map((day) => {
    const count = byDay.get(day) ?? 0;
    return { day, date: shortDay(day, day), count, ratio: count / most };
  });
}

export function countOnDay(counts: Days, day: string): number {
  return counts.find((entry) => entry.day === day)?.count ?? 0;
}
