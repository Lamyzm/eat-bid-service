/**
 * @module 책임: 공고마다 내 값이 낙찰값에서 얼마나 떨어졌는지를 그림 좌표로 옮긴다. 가운데 0이 낙찰값이고 위가 비싼 쪽이다. 공고 하나가 가로 한 칸이라 같은 시각에 개찰한
 * 공고도 겹치지 않는다. 좌표는 모두 0~100이고, 자리를 재지 않아 서버가 그린 첫 화면부터 맞다.
 */
import type { MyResultPointsWire, MyResultPointWire } from '@eatbid/contracts/api/v1/me';

import type { PeriodKind } from '@/app/(workspace)/results/_utils/period';
import { monthNumber, openingDay } from '@/app/(workspace)/results/_utils/kst-text';

/** 점 하나의 갈래다. `near`는 하한 위이면서 낙찰값과 0.1%p 이내인 값이다. */
export type MarkKind = 'won' | 'near' | 'above-floor' | 'below-floor';

export interface PlotMark {
  readonly businessId: string;
  /** 낙찰값과의 차이(%p)다. 그림 좌표에만 쓴다. */
  readonly gap: number;
  readonly kind: MarkKind;
}

export interface PlotRow {
  readonly auctionId: string;
  readonly openedAt: string;
  /** 하한과 낙찰값의 차이(%p)다. 하한을 모르면 null이다. */
  readonly floorGap: number | null;
  readonly marks: readonly PlotMark[];
}

function markKind(
  point: MyResultPointWire,
  { result }: MyResultPointWire['mine'][number],
  isOwn: boolean
): MarkKind | null {
  switch (result) {
    case 'won':
      return 'won';
    case 'above-floor':
      return point.near && isOwn ? 'near' : 'above-floor';
    case 'below-floor':
      return 'below-floor';
    default:
      return null;
  }
}

/** 낙찰값이 나온 공고만 견줄 수 있다. 차례는 응답(개찰 이른 순)을 따른다. */
export function plotRows({ rows }: Pick<MyResultPointsWire, 'rows'>): readonly PlotRow[] {
  return rows.flatMap((point) => {
    const { winning, floor, own } = point;
    if (winning === null) return [];
    const gapOf = (rate: string) => Number(rate) - Number(winning.value);
    return [
      {
        auctionId: point.auctionId,
        openedAt: point.openedAt,
        floorGap: floor === null ? null : gapOf(floor.value),
        marks: point.mine.flatMap((mine) => {
          if (mine.rate === null) return [];
          const kind = markKind(point, mine, mine.rate.value === own?.value);
          return kind === null
            ? []
            : [{ businessId: mine.businessId, gap: gapOf(mine.rate.value), kind }];
        })
      }
    ];
  });
}

export interface PlotRange {
  readonly high: number;
  readonly low: number;
}

/** 접은 칸이 보이는 범위(%p)다. 이보다 먼 값은 펼친 그림에서 본다. */
export const FACE_RANGE: PlotRange = { high: 1, low: -0.8 };

export interface PlotFrame {
  readonly x: (index: number) => number;
  readonly y: (gap: number) => number;
}

export function plotFrame(count: number, { high, low }: PlotRange): PlotFrame {
  return {
    x: (index) => ((index + 0.5) / Math.max(1, count)) * 100,
    y: (gap) => ((high - Math.max(low, Math.min(high, gap))) / (high - low)) * 100
  };
}

const inside = ({ high, low }: PlotRange, gap: number) => gap <= high && gap >= low;
const at = (value: number) => value.toFixed(3);

/** 갈래 하나의 점을 모두 담은 길 하나다. 점마다 요소를 만들면 한 해 화면에 수천 개가 선다. 둥근 끝의 길이 없는 선이 점이 된다. */
export function dotPath(rows: readonly PlotRow[], range: PlotRange, kind: MarkKind): string {
  const { x, y } = plotFrame(rows.length, range);
  return rows
    .flatMap((row, index) =>
      row.marks
        .filter((mark) => mark.kind === kind && inside(range, mark.gap))
        .map((mark) => `M${at(x(index))} ${at(y(kind === 'won' ? 0 : mark.gap))}h.001`)
    )
    .join('');
}

/** 공고마다 하한부터 낙찰값까지의 세로 막대다. 이 구간에 든 값이면 낙찰이다. */
export function bandPath(rows: readonly PlotRow[], range: PlotRange): string {
  const { x, y } = plotFrame(rows.length, range);
  return rows
    .map(({ floorGap }, index) =>
      floorGap === null ? '' : `M${at(x(index))} ${at(y(floorGap))}V${at(y(0))}`
    )
    .join('');
}

export type AxisUnit = 'day' | 'month' | 'year';

/** 달 하나면 날, 한 해면 달, 전체면 해를 적는다. */
export const AXIS_UNIT: Readonly<Record<PeriodKind, AxisUnit>> = {
  month: 'day',
  year: 'month',
  all: 'year'
};

/** 묶는 열쇠가 되는 `2026-11-23`의 앞 글자 수다. */
const KEY_LENGTH: Readonly<Record<AxisUnit, number>> = { day: 10, month: 7, year: 4 };

function tickLabel(day: string, unit: AxisUnit): string {
  switch (unit) {
    case 'day':
      return `${Number(day.slice(8))}일`;
    case 'month':
      return `${monthNumber(day)}월`;
    case 'year':
      return `${day.slice(0, 4)}년`;
  }
}

export interface AxisTick {
  readonly key: string;
  readonly label: string;
  readonly x: number;
}

/** 날짜 축이다. 이름표가 `gap`(그림 폭의 몫, 0~100)보다 붙으면 건너뛴다. */
export function axisTicks(
  rows: readonly PlotRow[],
  unit: AxisUnit,
  gap: number
): readonly AxisTick[] {
  const left = (index: number) => (index / Math.max(1, rows.length)) * 100;
  const ticks: AxisTick[] = [];
  let seen = '';
  let last = Number.NEGATIVE_INFINITY;
  rows.forEach((row, index) => {
    const day = openingDay(row.openedAt);
    const key = day.slice(0, KEY_LENGTH[unit]);
    if (key === seen) return;
    seen = key;
    if (left(index) - last < gap || left(index) > 100 - gap / 2) return;
    last = left(index);
    ticks.push({
      key,
      label: tickLabel(day, unit),
      x: last
    });
  });
  return ticks;
}
