/** @module 책임: 마감 막대가 설 날짜를 오늘부터 이어 센다. */
import { kstDateDays, kstDateTextOfDays } from '@/shared/lib/instant-clock';

/** 오늘부터 이어지는 날짜다. */
export function daysFrom(today: string, count: number): readonly string[] {
  const first = kstDateDays(today);
  return Array.from({ length: count }, (_, index) => kstDateTextOfDays(first + index));
}
