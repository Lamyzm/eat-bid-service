/** @module 책임: 넣을 공고가 쓰는 KST 날짜와 시각의 글 — `오늘`, `24일 화요일`, `10:00`, 반영 시각 `어제 18:30` — 을 정한다. */
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays,
  kstTimeOf
} from '@/shared/lib/instant-clock';

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'] as const;

export function weekdayName(day: string): string {
  return `${WEEKDAYS[(kstDateDays(day) + 4) % 7]}요일`;
}

export function kstDayOf(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant));
}

export function timeText(instant: string): string {
  const { hour, minute } = kstTimeOf(instantMilliseconds(instant));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** `24일`. 달이 바뀌면 `1월 4일`이다 — 날짜만으로는 어느 달인지 알 수 없다. */
export function shortDay(day: string, today: string): string {
  const date = `${Number(day.slice(8))}일`;
  return day.slice(0, 7) === today.slice(0, 7) ? date : `${Number(day.slice(5, 7))}월 ${date}`;
}

/** 묶음 머리와 막대 이름이다: `오늘`, `24일 화요일`. */
export function dayName(day: string, today: string): string {
  return day === today ? '오늘' : `${shortDay(day, today)} ${weekdayName(day)}`;
}

/** 사실 줄의 시각이다: `오늘 10:00`, `24일 10:00`. */
export function momentText(instant: string, today: string): string {
  const day = kstDayOf(instant);
  return `${day === today ? '오늘' : shortDay(day, today)} ${timeText(instant)}`;
}

/** 반영한 시각이다. 오늘이면 시각만, 어제면 `어제`, 그 밖은 날짜를 붙인다. */
export function sinceText(instant: string, asOf: string): string {
  const day = kstDayOf(instant);
  const today = kstDayOf(asOf);
  const distance = kstDateDays(today) - kstDateDays(day);
  if (distance === 0) return timeText(instant);
  const name = distance === 1 ? '어제' : `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;
  return `${name} ${timeText(instant)}`;
}

/** 오늘부터 이어지는 날짜다. */
export function daysFrom(today: string, count: number): readonly string[] {
  const first = kstDateDays(today);
  return Array.from({ length: count }, (_, index) => kstDateTextOfDays(first + index));
}

/** 토요일과 일요일인가다. */
export function isWeekend(day: string): boolean {
  const weekday = (kstDateDays(day) + 4) % 7;
  return weekday === 0 || weekday === 6;
}
