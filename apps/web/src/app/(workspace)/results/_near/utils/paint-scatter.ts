/**
 * @module 책임: 펼친 점 그림을 canvas에 그린다 — 눈금선, 하한부터 낙찰값까지의 막대, 낙찰값 선, 방식의 도형, 내 값의 점. 한 해면 값이 수천 개라 요소로
 * 만들지 않는다. 상태가 없고, 받은 줄과 크기만으로 그린다.
 */
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

import type { Canvas } from '@/app/(workspace)/results/_utils/canvas';
import { METHOD_PATH } from '@/app/(workspace)/results/_utils/method-path';
import { METHODS } from '@/app/(workspace)/results/_utils/methods';
import type { FullRow, PlotScale } from './full-plot';
import { plotFrame, type PlotMark } from './scatter';

export type Series = 'mine' | ValueMethod;

/** 맨 위와 맨 아래 값의 점이 잘리지 않게 그림 위아래에 두는 자리(px)다. 눈금 이름표도 같은 값을 쓴다. */
export const PLOT_EDGE = 9;

export interface ScatterPicture {
  readonly rows: readonly FullRow[];
  readonly scale: PlotScale;
  readonly shown: ReadonlySet<Series>;
}

interface MarkLook {
  readonly fill: string;
  readonly stroke: string;
  readonly line: number;
  readonly size: number;
  readonly alpha: number;
}

/** 이 칸이 묻는 것은 0.1%p 이내의 공고다. 점이 수백 개여도 그 점이 먼저 보이게 나머지는 옅게 그린다. */
const FAR_ALPHA = 0.38;
/** 0.1%p 이내 점의 가장 작은 반지름(px)이다. */
const NEAR_SIZE = 4;
/** 찾는 점을 뒤에 그려 가려지지 않게 한다. */
const PAINT_ORDER: readonly (readonly PlotMark['kind'][])[] = [
  ['below-floor', 'above-floor'],
  ['won'],
  ['near']
];

const clamp = (low: number, value: number, high: number) => Math.min(high, Math.max(low, value));

export function paintScatter(canvas: Canvas, { rows, scale, shown }: ScatterPicture): void {
  const { context, width, height, color } = canvas;
  const { range, ticks } = scale;
  const frame = plotFrame(rows.length, range);
  const slot = width / Math.max(1, rows.length);
  const x = (index: number) => (frame.x(index) / 100) * width;
  const y = (gap: number) => PLOT_EDGE + (frame.y(gap) / 100) * (height - 2 * PLOT_EDGE);
  const radius = clamp(2.4, slot * 0.4, 6.5);

  const across = (gap: number) => {
    context.beginPath();
    context.moveTo(0, y(gap));
    context.lineTo(width, y(gap));
    context.stroke();
  };
  /** 배율 밖의 값은 가장자리에 옅은 세모로 남긴다. 배율 안이면 false다. */
  const pointedOut = (index: number, gap: number, fill: string): boolean => {
    if (gap <= range.high && gap >= range.low) return false;
    const up = gap > 0 ? -1 : 1;
    const edge = gap > 0 ? 2 : height - 2;
    context.globalAlpha = 0.35;
    context.fillStyle = fill;
    context.beginPath();
    context.moveTo(x(index), edge);
    context.lineTo(x(index) + radius, edge - up * radius * 1.4);
    context.lineTo(x(index) - radius, edge - up * radius * 1.4);
    context.fill();
    context.globalAlpha = 1;
    return true;
  };

  context.lineWidth = 1;
  context.strokeStyle = color('--eb-line');
  for (const { gap } of ticks) if (gap !== 0) across(gap);

  context.lineWidth = clamp(1.2, slot * 0.62, 12);
  context.strokeStyle = color('--eb-tile-amber-mark');
  context.beginPath();
  rows.forEach(({ floorGap }, index) => {
    if (floorGap === null) return;
    context.moveTo(x(index), y(floorGap));
    context.lineTo(x(index), y(0));
  });
  context.stroke();

  context.lineWidth = 2.5;
  context.strokeStyle = color('--eb-tile-won');
  across(0);

  const panel = color('--eb-panel');
  const eatbid = color('--eb-eatbid');
  // 고른 방식의 값은 다른 방식 하나와 늘 같다. 마름모가 맨 위에 서야 가려지지 않는다.
  for (const method of METHODS.toReversed()) {
    if (!shown.has(method)) continue;
    const shape = new Path2D(METHOD_PATH[method]);
    const zoom = (radius * 0.95) / 5;
    rows.forEach(({ methods }, index) => {
      for (const { gap, below } of methods[method]) {
        if (pointedOut(index, gap, eatbid)) continue;
        context.save();
        context.translate(x(index), y(gap));
        context.scale(zoom, zoom);
        context.fillStyle = below ? panel : eatbid;
        context.strokeStyle = below ? eatbid : panel;
        context.lineWidth = (below ? 1.8 : 1) / zoom;
        // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- 배열의 fill이 아니라 canvas의 칠하기다
        context.fill(shape);
        context.stroke(shape);
        context.restore();
      }
    });
  }

  if (!shown.has('mine')) return;
  const brand = color('--eb-brand');
  const look: Readonly<Record<PlotMark['kind'], MarkLook>> = {
    'below-floor': {
      fill: panel,
      stroke: color('--eb-tile-blue-past'),
      line: 1.6,
      size: radius,
      alpha: FAR_ALPHA
    },
    'above-floor': { fill: brand, stroke: panel, line: 1, size: radius, alpha: FAR_ALPHA },
    near: {
      fill: brand,
      stroke: panel,
      line: 1.5,
      size: Math.max(radius + 1, NEAR_SIZE),
      alpha: 1
    },
    won: { fill: color('--eb-tile-won'), stroke: panel, line: 2, size: radius + 1.5, alpha: 1 }
  };
  for (const drawn of PAINT_ORDER)
    rows.forEach(({ marks }, index) => {
      for (const { gap, kind } of marks) {
        if (!drawn.includes(kind) || pointedOut(index, gap, brand)) continue;
        const { fill, stroke, line, size, alpha } = look[kind];
        context.globalAlpha = alpha;
        context.fillStyle = fill;
        context.strokeStyle = stroke;
        context.lineWidth = line;
        context.beginPath();
        context.arc(x(index), y(kind === 'won' ? 0 : gap), size, 0, 2 * Math.PI);
        context.fill();
        context.stroke();
        context.globalAlpha = 1;
      }
    });
}
