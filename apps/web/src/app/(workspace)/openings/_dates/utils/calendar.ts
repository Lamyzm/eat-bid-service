/** @module 책임: 달력 한 달의 칸 배치와, 자판으로 옮길 때 다음에 설 날을 정한다. 공고가 없는 날은 누를 수 없어 건너뛴다. */
import { kstDateDays, kstDateTextOfDays } from '@/shared/lib/instant-clock';
import { daysOfMonth, shiftMonth, weekdayOf } from '@/shared/lib/kst-text';

const WEEK = 7;
/** 달마다 줄 수가 달라 판의 높이가 바뀌지 않게 늘 여섯 줄을 둔다. */
const WEEKS = 6;

export const monthOf = (day: string): string => day.slice(0, 7);

/** 일요일부터 이레씩 묶은 여섯 줄이다. 그 달이 아닌 칸은 null이다. */
export function monthWeeks(month: string): readonly (readonly (string | null)[])[] {
  const days = daysOfMonth(month);
  const lead = weekdayOf(`${month}-01`);
  return Array.from({ length: WEEKS }, (_, week) =>
    Array.from({ length: WEEK }, (_empty, weekday) => days[week * WEEK + weekday - lead] ?? null)
  );
}

const STEPS: Readonly<Partial<Record<string, number>>> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -WEEK,
  ArrowDown: WEEK
};
const MONTHS: Readonly<Partial<Record<string, 1 | -1>>> = { PageUp: -1, PageDown: 1 };

export interface CalendarDay {
  readonly day: string;
  /** 고른 지역의 공고 수다. 개찰이 있는 날이어도 그 지역에서는 0건일 수 있다. */
  readonly count: number;
}

export interface OpenDays {
  /** 누를 수 있는 날들이다. 이른 날부터다. */
  readonly days: readonly string[];
  readonly isOpen: (day: string) => boolean;
}

/** 공고가 한 건도 없는 날의 단추는 꺼져 있어 초점이 서지 못한다. */
export function openDaysOf(days: readonly CalendarDay[]): OpenDays {
  const open = new Set(days.filter(({ count }) => count > 0).map(({ day }) => day));
  return { days: Array.from(open), isOpen: (day) => open.has(day) };
}

/** 누른 자판이 옮겨 갈 날이다. 달력이 받지 않는 자판이거나 더 갈 날이 없으면 null이다. */
export function dayAfterKey(key: string, day: string, { days, isOpen }: OpenDays): string | null {
  const [first, last] = [days[0], days.at(-1)];
  if (first === undefined || last === undefined) return null;
  const step = STEPS[key];
  if (step !== undefined) {
    let next = day;
    do next = kstDateTextOfDays(kstDateDays(next) + step);
    while (next >= first && next <= last && !isOpen(next));
    return next >= first && next <= last ? next : null;
  }
  const months = MONTHS[key];
  if (months === undefined) return null;
  const month = shiftMonth(monthOf(day), months);
  return dayInMonth(month, days);
}

/** 그 달에서 먼저 설 날이다. 누를 수 있는 날이 없으면 null이다. */
export function dayInMonth(month: string, days: readonly string[]): string | null {
  return days.find((day) => monthOf(day) === month) ?? null;
}
