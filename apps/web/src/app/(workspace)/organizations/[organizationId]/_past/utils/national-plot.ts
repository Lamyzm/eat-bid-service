/**
 * @module 책임: 전국 낙찰 옅은 점과 품목별 달 가운데 선을 학교 지난 공고 그림의 자리(`pastGeometry`)로 옮긴다 — 보이는 기간 밖·세로 위 끝 위의
 * 값은 그리지 않고, 하한선 아래 값은 하한미달 띠 안에 둔다.
 */
import type { NationalAwardPointWire } from '@eatbid/contracts/api/v1/analysis';

import { instantMilliseconds, kstMonthMiddleMilliseconds } from '@/shared/lib/instant-clock';

import { plotNumber } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import type { TrendLine } from './national-filter';
import type { PastGeometry } from './past-plot';

/** 계약 점을 `[개찰 밀리초, 하한선 위 %p, …]`로 편다. 2만 점을 그릴 때마다 글을 다시 읽지 않게 한 번만 옮긴다. */
export function hazePoints(points: readonly NationalAwardPointWire[]): Float64Array {
  const flat = new Float64Array(points.length * 2);
  points.forEach((point, index) => {
    flat[index * 2] = instantMilliseconds(point.openedAt);
    flat[index * 2 + 1] = plotNumber(point.aboveFloorPp.value);
  });
  return flat;
}

interface PlotWindow {
  readonly from: number;
  readonly to: number;
  readonly top: number;
}

/** 옅은 점의 틀 안 px 자리다. 보이는 기간 밖과 세로 위 끝 위의 점은 뺀다 — 위 끝을 넘는 학교 점을 `↑ N건`으로 세는 것과 달리 바탕이라 세지 않는다. */
export function hazePixels(
  points: Float64Array,
  geometry: PastGeometry,
  span: PlotWindow
): Float32Array {
  const pixels = new Float32Array(points.length);
  let used = 0;
  for (let index = 0; index + 1 < points.length; index += 2) {
    const at = points[index] ?? 0;
    const gap = points[index + 1] ?? 0;
    if (at < span.from || at > span.to || gap > span.top) continue;
    pixels[used] = geometry.xOf(at);
    pixels[used + 1] = geometry.yOf(gap);
    used += 2;
  }
  return pixels.subarray(0, used);
}

/**
 * 건수가 이보다 적은 달의 가운데는 속 빈 점으로 그린다. 한두 건의 가운데는 그 공고 값 자체라 흐름처럼 읽히면 안 되지만, 빼거나 앞뒤 달로
 * 메우면 화면이 값을 지어낸다(§9.5) — 그래서 값은 그대로 두고 꼴만 약하게 한다. 5는 가운데가 공고 하나에 끌리지 않는 가장 작은 홀수 묶음이다.
 */
export const THIN_MONTH_COUNT = 5;

export interface TrendPoint {
  readonly x: number;
  readonly y: number;
  readonly thin: boolean;
}

/**
 * 품목 선 하나의 자리다. 달 가운데 날짜에 점을 두고 잇는다. 보이는 기간 밖 달은 빼고, 세로 위 끝을 넘는 달에서는 선을 끊는다(`segments`) —
 * 위 끝에 붙여 그리면 없는 값을 그린다.
 */
export function trendPoints(
  line: TrendLine,
  geometry: PastGeometry,
  span: PlotWindow
): {
  readonly points: readonly TrendPoint[];
  readonly segments: readonly (readonly TrendPoint[])[];
} {
  const points: TrendPoint[] = [];
  const segments: TrendPoint[][] = [];
  let current: TrendPoint[] = [];
  for (const month of line.months) {
    const at = kstMonthMiddleMilliseconds(month.month);
    if (at < span.from || at > span.to) continue;
    const gap = plotNumber(month.medianPp);
    if (gap > span.top) {
      if (current.length > 0) segments.push(current);
      current = [];
      continue;
    }
    const point = {
      x: geometry.xOf(at),
      y: geometry.yOf(gap),
      thin: month.count < THIN_MONTH_COUNT
    };
    points.push(point);
    current.push(point);
  }
  if (current.length > 0) segments.push(current);
  return { points, segments };
}
