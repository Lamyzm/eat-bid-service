/**
 * @module 책임: 전국 칸이 날짜를 부르는 말 — 다음 개찰일 `내일`·`월요일`, 지난 날 `지난 금요일`, 반영 시각 `어제 18:30` — 을 정한다. 지난 날과 반영 시각의 말은
 * `shared/lib/kst-text`의 것이다.
 */
import { kstDateDays } from '@/shared/lib/instant-clock';
import {
  dateText,
  kstDayOf,
  sinceText,
  timeText,
  WEEKDAY_REACH,
  weekdayName
} from '@/shared/lib/kst-text';

export { kstDayOf, pastDayName, sinceText } from '@/shared/lib/kst-text';

/** 다가오는 날의 이름이다: `오늘`, `내일`, `월요일`, `1월 4일`. */
export function comingDayName(day: string, today: string): string {
  const distance = kstDateDays(day) - kstDateDays(today);
  if (distance === 0) return '오늘';
  if (distance === 1) return '내일';
  return distance > 1 && distance <= WEEKDAY_REACH ? weekdayName(day) : dateText(day);
}

/** 나란히 놓일 시각들의 글이다. `어제 18:30` 옆에 `10:30`만 쓰면 그것도 어제로 읽힌다. 다른 날이 섞이면 오늘도 적는다. */
export function sinceTextAmong(
  instants: readonly string[],
  asOf: string
): (instant: string) => string {
  const today = kstDayOf(asOf);
  const isMixed = instants.some((instant) => kstDayOf(instant) !== today);
  return (instant) =>
    isMixed && kstDayOf(instant) === today ? `오늘 ${timeText(instant)}` : sinceText(instant, asOf);
}
