/** @module 책임: 다이얼이 다루는 시각의 범위와 그 안에서의 몫을 정한다. 9시부터 17시까지이고, 그 밖의 시각에 마감하는 공고가 있으면 그만큼 넓힌다. */
import { kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';

export interface HourRange {
  readonly from: number;
  readonly to: number;
}

export function hourRange(hours: readonly number[]): HourRange {
  return { from: Math.min(9, ...hours), to: Math.max(17, ...hours) };
}

/** 첫 시각에서 그 시각까지의 몫(0~1)이다. 범위 밖의 시각은 끝에 멈춘다. */
export function hourShare(hour: number, { from, to }: HourRange): number {
  return (Math.min(to, Math.max(from, hour)) - from) / (to - from);
}

/** 이름이 서는 시각이다. */
export function hoursIn({ from, to }: HourRange): readonly number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

/** 오늘 지금의 시각(시, 분은 소수)이다. 오늘이 아닌 날은 하나도 지나지 않아 null이다. */
export function hourOfNow(day: string, now: number): number | null {
  if (day !== kstDateTextOf(now)) return null;
  const { hour, minute } = kstTimeOf(now);
  return hour + minute / 60;
}
