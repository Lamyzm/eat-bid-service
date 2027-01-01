/** @module 책임: 공고 상세의 날짜 글(`11월 20일`, `11월 20일 금요일 11:00`, `11:20`)을 계약 시각에서 한 꼴로 만든다. */
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstMonthDayOf,
  kstTimeOf
} from '@/shared/lib/instant-clock';

const WEEKDAYS = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'] as const;

export function monthDayText(instant: string): string {
  return kstMonthDayOf(instantMilliseconds(instant));
}

export function clockText(instant: string): string {
  const { hour, minute } = kstTimeOf(instantMilliseconds(instant));
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function weekdayText(instant: string): string {
  // 1970-01-01은 목요일이다.
  return WEEKDAYS[(kstDateDays(kstDateTextOf(instantMilliseconds(instant))) + 4) % 7] ?? '';
}

export function dayClockText(instant: string): string {
  return `${monthDayText(instant)} ${weekdayText(instant)} ${clockText(instant)}`;
}

/** `2025년 9월` */
export function yearMonthText(instant: string): string {
  const [year = '', month] = kstDateTextOf(instantMilliseconds(instant)).split('-');
  return `${year}년 ${Number(month)}월`;
}

/** `26.11.20` */
export function dotDate(date: string): string {
  const [year = '', month, day] = date.split('-');
  return `${year.slice(2)}.${Number(month)}.${Number(day)}`;
}

export function dotDateOf(instant: string): string {
  return dotDate(kstDateTextOf(instantMilliseconds(instant)));
}
