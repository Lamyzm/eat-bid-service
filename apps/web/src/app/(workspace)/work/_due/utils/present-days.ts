/** @module 책임: 마감일마다의 건수를 막대가 설 날짜의 목록으로 옮긴다. 마감하는 공고가 하나도 없는 주말은 자리를 차지하지 않는다. */
import { MAX_FACET_CLOSING_DAYS, type OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import { dayName, isWeekend, shortDay, weekdayName } from '@/app/(workspace)/work/_utils/day-text';
import { daysFrom } from './day-list';

/** 접힌 칸에 서는 날의 수이고, 펼친 칸도 이보다 적게 서지 않는다. */
const FACE_DAYS = 6;
/** 응답이 싣는 마감 막대의 날 수와 같다. 이보다 먼 날은 막대로 세우지 않는다. */
const MAX_DAYS = MAX_FACET_CLOSING_DAYS;

export interface DueDay {
  readonly day: string;
  /** `오늘`, `24일 화요일` */
  readonly name: string;
  /** 막대 아래 두 줄이다: `24일`, `화` */
  readonly date: string;
  readonly weekday: string;
  readonly count: number;
  /** 가장 많은 날을 1로 본 높이다. */
  readonly ratio: number;
}

type Days = OpenAuctionFacets['closingDays'];

/** @param open 거름이 없을 때의 건수다. 설 주말을 이것으로 정해, 조건을 바꿔도 막대가 옆으로 움직이지 않는다. */
export function dueDays(counts: Days, open: Days, today: string): readonly DueDay[] {
  const byDay = new Map(counts.map(({ day, count }) => [day, count]));
  const openDays = new Set(open.map(({ day }) => day));
  const last = counts.reduce((far, { day }) => (day > far ? day : far), today);
  const shown = daysFrom(today, MAX_DAYS).filter(
    (day) => !isWeekend(day) || openDays.has(day) || byDay.has(day)
  );
  const reach = Math.max(FACE_DAYS, shown.findLastIndex((day) => day <= last) + 1);
  return withRatio(shown.slice(0, reach), byDay, today);
}

/** 접힌 칸은 보이는 날끼리만 견준다. 뒤에 아주 많은 날이 있어도 눈앞의 막대가 납작해지지 않는다. */
export function faceDays(counts: Days, open: Days, today: string): readonly DueDay[] {
  const byDay = new Map(counts.map(({ day, count }) => [day, count]));
  return withRatio(
    dueDays(counts, open, today)
      .slice(0, FACE_DAYS)
      .map(({ day }) => day),
    byDay,
    today
  );
}

function withRatio(
  days: readonly string[],
  byDay: ReadonlyMap<string, number>,
  today: string
): readonly DueDay[] {
  const most = Math.max(1, ...days.map((day) => byDay.get(day) ?? 0));
  return days.map((day) => {
    const count = byDay.get(day) ?? 0;
    return {
      day,
      name: dayName(day, today),
      date: day === today ? '오늘' : shortDay(day, today),
      weekday: weekdayName(day).slice(0, 1),
      count,
      ratio: count / most
    };
  });
}

export function countOnDay(counts: Days, day: string): number {
  return counts.find((entry) => entry.day === day)?.count ?? 0;
}
