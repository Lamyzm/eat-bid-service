/** @module 책임: 달마다 보기의 세로축 범위와 눈금, 달마다의 자리, 이 학교 낙찰 점의 자리를 셈한다. */
import { linearScale } from '@/shared/ui/plot/scale';

import type { MarketMonth, MonthSpread } from './months';

const TOP = 14;
const BOTTOM = 20;
const ROOM = 0.12;
const TICK_SPACE = 40;
const STEPS = [0.1, 0.2, 0.5, 1, 2] as const;
/** 한 달에 이 학교 낙찰이 여럿이면 옆으로 벌린다. */
const SPREAD = 11;

export interface MonthScale {
  readonly ticks: readonly { readonly value: number; readonly y: number; readonly text: string }[];
  readonly y: (value: number) => number;
}

export function monthScale(
  months: readonly MarketMonth[],
  chart: 'mean' | 'box',
  height: number
): MonthScale {
  const values = months.flatMap(({ spread, school }) => [
    ...(spread === null
      ? []
      : chart === 'mean'
        ? [spread.p25.at, spread.p75.at, spread.mean.at]
        : [spread.p10.at, spread.p90.at]),
    ...school.map(({ at }) => at)
  ]);
  const low = Math.min(...values) - ROOM;
  const high = Math.max(...values) + ROOM;
  const { toPixel } = linearScale([high, low], [TOP, height - BOTTOM]);
  const space = ((high - low) / Math.max(1, height - TOP - BOTTOM)) * TICK_SPACE;
  const step = STEPS.find((each) => each >= space) ?? 5;
  const first = Math.ceil(low / step);
  return {
    y: toPixel,
    ticks: Array.from({ length: Math.max(0, Math.floor(high / step) - first + 1) }, (_, index) => {
      const value = Number(((first + index) * step).toFixed(1));
      return { value, y: toPixel(value), text: value.toFixed(1) };
    })
  };
}

export interface MonthPlace {
  readonly key: string;
  readonly x: number;
  readonly spread: MonthSpread;
}

/** 낙찰이 있는 달만 자리를 갖는다. 빈 달은 선이 건너 잇는다. */
export function monthPlaces(months: readonly MarketMonth[], column: number): readonly MonthPlace[] {
  return months.flatMap(({ key, spread }, index) =>
    spread === null ? [] : [{ key, spread, x: (index + 0.5) * column }]
  );
}

export function schoolDots(
  months: readonly MarketMonth[],
  column: number,
  scale: MonthScale
): readonly { readonly key: string; readonly x: number; readonly y: number }[] {
  return months.flatMap(({ key, school }, index) =>
    school.map(({ at }, order) => ({
      key: `${key}-${order}`,
      x: (index + 0.5) * column + (order - (school.length - 1) / 2) * SPREAD,
      y: scale.y(at)
    }))
  );
}

export function pathOf(points: readonly { readonly x: number; readonly y: number }[]): string {
  return points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'}${x} ${y}`).join('');
}
