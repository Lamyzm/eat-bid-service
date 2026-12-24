/**
 * @module 책임: 펼친 점 그림의 줄 — 공고마다 하한, 내 값, 방식마다의 값이 낙찰값에서 떨어진 만큼 — 과 정렬, 배율, 세로 눈금을 정한다. 좌표와 그리는 일은
 * 맡지 않는다.
 */
import type {
  MyResultPointsWire,
  MyResultPointWire,
  ValueMethod
} from '@eatbid/contracts/api/v1/me';

import { METHODS } from '@/app/(workspace)/results/_utils/methods';
import { plotRows, type PlotRange, type PlotRow } from './scatter';

export interface MethodMark {
  readonly gap: number;
  /** 하한보다 낮은 값이다. 도형의 속을 비운다. */
  readonly below: boolean;
}

export interface FullRow extends PlotRow {
  readonly methods: Readonly<Record<ValueMethod, readonly MethodMark[]>>;
}

function methodMarks(
  { mine }: MyResultPointWire,
  winning: number,
  method: ValueMethod
): readonly MethodMark[] {
  // 사업장이 달라도 같은 방식은 대개 같은 값을 낸다. 같은 자리에 여러 번 찍지 않는다.
  const byRate = new Map<string, MethodMark>();
  for (const { methods } of mine) {
    const found = methods?.[method];
    if (found === undefined || found === null || byRate.has(found.rate.value)) continue;
    byRate.set(found.rate.value, {
      gap: Number(found.rate.value) - winning,
      below: found.belowFloor === true
    });
  }
  return [...byRate.values()];
}

export function fullRows({ rows }: Pick<MyResultPointsWire, 'rows'>): readonly FullRow[] {
  return rows.flatMap((point) => {
    const [row] = plotRows({ rows: [point] });
    if (row === undefined || point.winning === null) return [];
    const winning = Number(point.winning.value);
    const marks = METHODS.map((method) => [method, methodMarks(point, winning, method)] as const);
    return [{ ...row, methods: Object.fromEntries(marks) as FullRow['methods'] }];
  });
}

export type PlotOrder = 'day' | 'near';

const least = (gaps: readonly number[], base: number) =>
  gaps.length === 0 ? null : base + Math.min(...gaps.map(Math.abs));

/** 낙찰한 공고가 맨 앞이고, 하한 위의 값이 낙찰값에 가까운 차례다. 하한미달만 있는 공고는 그 뒤다. */
function distance({ marks }: PlotRow): number {
  if (marks.some(({ kind }) => kind === 'won')) return 0;
  const above = marks.filter(({ kind }) => kind !== 'below-floor').map(({ gap }) => gap);
  const below = marks.filter(({ kind }) => kind === 'below-floor').map(({ gap }) => gap);
  return least(above, 0) ?? least(below, 100) ?? 1000;
}

export function orderedRows(rows: readonly FullRow[], order: PlotOrder): readonly FullRow[] {
  return order === 'day' ? rows : rows.toSorted((left, right) => distance(left) - distance(right));
}

/**
 * 가까운 순으로 볼 때 배율 안에 내 값이나 낙찰이 있는 공고만 남긴다. 나머지까지 그리면 점이 위아래 끝에 붙어 볼 공고가 왼쪽에 몰린다. 하나도 없으면 다 그린다.
 */
export function withinReach(rows: readonly FullRow[], { range }: PlotScale): readonly FullRow[] {
  const inside = rows.filter(({ marks }) =>
    marks.some(({ gap }) => gap >= range.low && gap <= range.high)
  );
  return inside.length === 0 ? rows : inside;
}

export const ZOOMS = [
  { value: '2', label: '±2%p' },
  { value: '0.5', label: '±0.5' },
  { value: '0.1', label: '±0.1' }
] as const;
export type Zoom = (typeof ZOOMS)[number]['value'];

export interface PlotScale {
  readonly range: PlotRange;
  /** 위에서 아래로다. 0은 낙찰값이다. */
  readonly ticks: readonly { readonly gap: number; readonly label: string }[];
}

const scaleOf = (reach: number, digits: number): PlotScale => ({
  range: { high: reach, low: -reach },
  ticks: [reach, reach / 2, 0, -reach / 2, -reach].map((gap) => ({
    gap,
    label: gap === 0 ? '낙찰값' : `${gap > 0 ? '+' : '−'}${Math.abs(gap).toFixed(digits)}`
  }))
});

export const PLOT_SCALE: Readonly<Record<Zoom, PlotScale>> = {
  '2': scaleOf(2, 0),
  '0.5': scaleOf(0.5, 2),
  '0.1': scaleOf(0.1, 2)
};
