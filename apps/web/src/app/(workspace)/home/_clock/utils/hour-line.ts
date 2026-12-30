/** @module 책임: 가로 시각 줄의 자리를 정한다. 9시부터 17시까지이고, 그 밖의 시각에 마감하는 공고가 있으면 그만큼 넓힌다. */
import { kstDateTextOf, kstTimeOf } from '@/shared/lib/instant-clock';

export interface HourRange {
  readonly from: number;
  readonly to: number;
}

export function hourRange(hours: readonly number[]): HourRange {
  return { from: Math.min(9, ...hours), to: Math.max(17, ...hours) };
}

/** 줄의 왼쪽 끝에서 그 시각까지의 몫(0~1)이다. 줄 밖의 시각은 끝에 멈춘다. */
export function hourShare(hour: number, { from, to }: HourRange): number {
  return (Math.min(to, Math.max(from, hour)) - from) / (to - from);
}

/** 공고가 있는 가장 가까운 다른 시각까지의 시간 수다. 다른 시각이 없으면 줄이 넓어도 두 시간이면 넉넉하다. */
export function hourGap(hour: number, taken: readonly number[]): number {
  return Math.min(2, ...taken.flatMap((other) => (other === hour ? [] : [Math.abs(other - hour)])));
}

/** 줄에 이름이 서는 시각이다. */
export function hoursIn({ from, to }: HourRange): readonly number[] {
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

/** 오늘 지금의 시각(시, 분은 소수)이다. 오늘이 아닌 날은 하나도 지나지 않아 null이다. */
export function hourOfNow(day: string, now: number): number | null {
  if (day !== kstDateTextOf(now)) return null;
  const { hour, minute } = kstTimeOf(now);
  return hour + minute / 60;
}
