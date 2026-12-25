/**
 * @module 책임: 전국 칸이 날짜를 부르는 말 — 다음 개찰일 `내일`·`월요일`, 지난 날 `지난 금요일`, 반영 시각 `어제 18:30` — 을 정한다.
 */
import { instantMilliseconds, kstDateDays, kstDateTextOf } from '@/shared/lib/instant-clock';

import { timeText, weekdayName } from './kst-text';

/** 요일만으로 어느 날인지 아는 거리다. 7일이면 오늘과 요일이 같아 날짜로 쓴다. */
const WEEKDAY_REACH = 6;

function dateName(day: string): string {
  return `${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일`;
}

export function kstDayOf(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant));
}

/** 다가오는 날의 이름이다: `오늘`, `내일`, `월요일`, `1월 4일`. */
export function comingDayName(day: string, today: string): string {
  const distance = kstDateDays(day) - kstDateDays(today);
  if (distance === 0) return '오늘';
  if (distance === 1) return '내일';
  return distance > 1 && distance <= WEEKDAY_REACH ? weekdayName(day) : dateName(day);
}

/** 지난 날의 이름이다: `어제`, `지난 금요일`, `12월 5일`. */
export function pastDayName(day: string, today: string): string {
  const distance = kstDateDays(today) - kstDateDays(day);
  if (distance === 1) return '어제';
  return distance > 1 && distance <= WEEKDAY_REACH ? `지난 ${weekdayName(day)}` : dateName(day);
}

/** 반영한 시각이다. 오늘이면 시각만, 아니면 날을 앞에 붙인다. */
export function sinceText(instant: string, asOf: string): string {
  const day = kstDayOf(instant);
  const today = kstDayOf(asOf);
  return day === today ? timeText(instant) : `${pastDayName(day, today)} ${timeText(instant)}`;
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
