/**
 * @module 책임: 홈이 쓰는 KST 날짜·시각 글 — `11월 23일 월요일`, `11:00`, `내일`, `18분` — 을 정한다. 브라우저 시간대를 쓰지 않는다.
 */
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays,
  kstTimeOf
} from '@/shared/lib/instant-clock';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;
const MINUTE = 60_000;

/** 요일 번호다(일요일 0). 1970-01-01은 목요일이다. */
export function weekdayOf(day: string): number {
  return (kstDateDays(day) + 4) % 7;
}

export function weekdayName(day: string): string {
  return `${WEEKDAYS[weekdayOf(day)]}요일`;
}

/** `2026-11-23` → `11월 23일 월요일`. */
export function dayTitle(day: string): string {
  return `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일 ${weekdayName(day)}`;
}

/** 개찰 시각 글 `11:00`이다. */
export function timeText(instant: string): string {
  const { hour, minute } = kstTimeOf(instantMilliseconds(instant));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** 지금의 날짜와 시각 글 `11월 23일 월요일 10:42`다. */
export function nowTitle(now: number): string {
  const { hour, minute } = kstTimeOf(now);
  return `${dayTitle(kstDateTextOf(now))} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** 오늘이면 `오늘`, 내일이면 `내일`, 그 밖은 `27일`이다. 다음 개찰은 31일 안이라 날짜만으로 달이 헷갈리지 않는다. */
export function relativeDay(day: string, today: string): string {
  const distance = kstDateDays(day) - kstDateDays(today);
  if (distance === 0) return '오늘';
  if (distance === 1) return '내일';
  return `${Number(day.slice(8))}일`;
}

/** 남은 시간을 분까지 쓴다: `18분`, `2시간 5분`. 초가 남으면 올린다 — 10:42:30의 11:00은 `18분`이다. */
export function leftMinutesText(milliseconds: number): string {
  const total = Math.max(1, Math.ceil(milliseconds / MINUTE));
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (hours === 0) return `${minutes}분`;
  return minutes === 0 ? `${hours}시간` : `${hours}시간 ${minutes}분`;
}

/** 남은 시간을 초까지 쓴다: `17분 59초`. */
export function leftSecondsText(milliseconds: number): string {
  const total = Math.max(0, Math.floor(milliseconds / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = `${String(total % 60).padStart(2, '0')}초`;
  return hours === 0 ? `${minutes}분 ${seconds}` : `${hours}시간 ${minutes}분 ${seconds}`;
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
