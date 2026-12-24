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

export function dayClockText(instant: string): string {
  const at = instantMilliseconds(instant);
  // 1970-01-01은 목요일이다.
  const weekday = WEEKDAYS[(kstDateDays(kstDateTextOf(at)) + 4) % 7] ?? '';
  return `${kstMonthDayOf(at)} ${weekday} ${clockText(instant)}`;
}
