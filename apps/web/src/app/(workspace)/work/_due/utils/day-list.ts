/** @module 책임: 마감 막대가 설 날짜를 오늘부터 이어 세고 주말을 가린다. */
import { kstDateDays, kstDateTextOfDays } from '@/shared/lib/instant-clock';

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
