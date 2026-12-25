/**
 * @module 책임: 여러 화면이 함께 쓰는 KST 날짜·시각·달 글 — `11월 23일`, `11:00`, `2026년 11월` — 과 달 옮기기를 정한다. 브라우저 시간대를 쓰지 않는다.
 */
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays,
  kstTimeOf
} from './instant-clock';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** 시각의 KST 날짜다(`2026-11-23`). */
export function kstDayOf(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant));
}

/** 요일 번호다(일요일 0). 1970-01-01은 목요일이다. */
export function weekdayOf(day: string): number {
  return (kstDateDays(day) + 4) % 7;
}

export function weekdayName(day: string): string {
  return `${WEEKDAYS[weekdayOf(day)]}요일`;
}

/** `2026-11-23` → `11월 23일`. */
export function dateText(day: string): string {
  return `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;
}

/** `2026-11-23` → `11월 23일 월요일`. */
export function dayTitle(day: string): string {
  return `${dateText(day)} ${weekdayName(day)}`;
}

/** 개찰 시각 글 `11:00`이다. */
export function timeText(instant: string): string {
  const { hour, minute } = kstTimeOf(instantMilliseconds(instant));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** 달 글을 앞뒤로 옮긴다: `shiftMonth('2026-01', -1)` → `2025-12`. */
export function shiftMonth(month: string, months: number): string {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1 + months;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}

/** 그 달의 모든 날짜다(이른 날부터). */
export function daysOfMonth(month: string): readonly string[] {
  const first = kstDateDays(`${month}-01`);
  const next = kstDateDays(`${shiftMonth(month, 1)}-01`);
  return Array.from({ length: next - first }, (_, index) => kstDateTextOfDays(first + index));
}

export function monthNumber(month: string): number {
  return Number(month.slice(5, 7));
}

/** `2026-11` → `2026년 11월`. */
export function monthTitle(month: string): string {
  return `${month.slice(0, 4)}년 ${monthNumber(month)}월`;
}
