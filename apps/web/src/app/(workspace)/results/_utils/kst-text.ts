/** @module 책임: 결과 화면이 쓰는 KST 달·날짜·시각 글과 달 옮기기 — `11월 23일`, `11:00`, `2026년 11월` — 을 정한다. 브라우저 시간대를 쓰지 않는다. */
import { instantMilliseconds, kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';

/** 개찰 시각의 KST 날짜다(`2026-11-23`). */
export function openingDay(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant));
}

/** `2026-11-23` → `11월 23일`. */
export function dateText(day: string): string {
  return `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;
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

export function monthNumber(month: string): number {
  return Number(month.slice(5, 7));
}

/** `2026-11` → `2026년 11월`. */
export function monthTitle(month: string): string {
  return `${month.slice(0, 4)}년 ${monthNumber(month)}월`;
}

/** 올해면 `11월 23일`, 다른 해면 `2025년 11월 23일`이다. */
export function dayInYear(day: string, thisMonth: string): string {
  const year = day.slice(0, 4);
  return year === thisMonth.slice(0, 4) ? dateText(day) : `${year}년 ${dateText(day)}`;
}

/** 표의 좁은 칸에 적는 날짜다: 올해면 `11.23`, 다른 해면 `25.11.23`이다. */
export function shortDay(day: string, thisMonth: string): string {
  const text = `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`;
  return day.slice(0, 4) === thisMonth.slice(0, 4) ? text : `${day.slice(2, 4)}.${text}`;
}
