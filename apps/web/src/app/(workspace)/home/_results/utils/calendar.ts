/**
 * @module 책임: 한 달을 주마다 한 줄인 달력으로 놓는다. eaT 개찰은 평일이라 월요일부터 금요일까지 다섯 열이고, 주말에 개찰한 공고가 있는 달만 일곱 열로
 * 넓힌다 — 주말 개찰을 숨기면 달력의 합이 이번 달 건수와 어긋난다.
 */
import { daysOfMonth, weekdayOf } from '@/app/(workspace)/home/_utils/kst-text';
import { hasNotices, type MonthDays, type ResultFigures } from './month-results';

export interface CalendarDay {
  readonly day: string;
  readonly date: number;
  /** 그날 넣은 공고가 없으면 null이다. */
  readonly figures: ResultFigures | null;
}

export interface CalendarWeek {
  /** 열마다 하루다. 이 달이 아닌 칸은 null이다. */
  readonly days: readonly (CalendarDay | null)[];
  /** 개찰한 공고가 없는 주는 낮게 그린다. */
  readonly busy: boolean;
}

export interface CalendarMonth {
  readonly heads: readonly string[];
  readonly weeks: readonly CalendarWeek[];
}

const HEADS = ['월', '화', '수', '목', '금', '토', '일'] as const;

/** 월요일이 0인 열 번호다. */
function columnOf(day: string): number {
  return (weekdayOf(day) + 6) % 7;
}

export function calendarMonth(month: string, days: MonthDays): CalendarMonth {
  const listed = new Map(
    days.filter((entry) => hasNotices(entry.figures)).map((entry) => [entry.day, entry.figures])
  );
  const columns = [...listed.keys()].some((day) => columnOf(day) > 4) ? 7 : 5;
  const weeks: (CalendarDay | null)[][] = [];
  let week: (CalendarDay | null)[] | undefined;
  for (const day of daysOfMonth(month)) {
    const column = columnOf(day);
    if (column >= columns) continue;
    if (week === undefined || column === 0) {
      week = Array.from({ length: columns }, () => null);
      weeks.push(week);
    }
    week[column] = { day, date: Number(day.slice(8)), figures: listed.get(day) ?? null };
  }
  return {
    heads: HEADS.slice(0, columns),
    weeks: weeks.map((entries) => ({
      days: entries,
      busy: entries.some((entry) => entry !== null && entry.figures !== null)
    }))
  };
}
