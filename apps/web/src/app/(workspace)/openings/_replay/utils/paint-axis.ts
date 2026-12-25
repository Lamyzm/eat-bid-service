/** @module 책임: 어두운 무대의 눈금선과 눈금 글을 그린다. 낙찰을 넓혀 보이는 동안에는 넓힌 구간에 맞는 잘게 나눈 눈금으로 바꾼다. */
import { share } from '@/app/(workspace)/openings/_utils/easing';
import { writeText } from '@/app/(workspace)/openings/_utils/brush';
import { floorTicks } from '@/app/(workspace)/openings/_utils/scale';

import { axisWidth, heightAt, heightOf, type Frame } from './frame';
import { floorCrosses, TICK_GAP } from './paint-floor';

/** 넓힌 구간에 눈금이 일곱 칸을 넘지 않는 가장 촘촘한 간격을 고른다. */
const STEPS = [1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01, 0.005, 0.002] as const;
const MOST_STEPS = 7;

export interface ZoomTick {
  readonly percent: number;
  readonly label: string;
}

export function zoomTicks({
  low,
  high
}: {
  readonly low: number;
  readonly high: number;
}): readonly ZoomTick[] {
  const step = STEPS.findLast((each) => (high - low) / each <= MOST_STEPS) ?? STEPS[0];
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
  const first = Math.ceil(low / step);
  const last = Math.floor(high / step);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => {
    const percent = (first + index) * step;
    return { percent, label: `${percent.toFixed(digits)}%` };
  });
}

/** 넓히기 시작하면 곧 하루 그림의 눈금이 지워지고, 거의 다 넓힌 뒤에 새 눈금이 나온다. */
const FINE_FROM = 0.7;
const LEAST_APART = 18;

export function paintAxis(frame: Frame): void {
  const { replay, geometry, shot, appeared } = frame;
  const coarse = 1 - share(shot.zoom * 5);
  for (const { at, label } of floorTicks(replay.floor.axis))
    paintTick(frame, heightAt(frame, at), label, { line: appeared, text: appeared * coarse });
  if (geometry.zoom === null || shot.zoom <= FINE_FROM) return;
  const alpha = appeared * share((shot.zoom - FINE_FROM) / (1 - FINE_FROM));
  let before = Infinity;
  for (const { percent, label } of zoomTicks(geometry.zoom)) {
    const y = heightOf(frame, percent);
    if (Math.abs(before - y) < LEAST_APART * frame.unit) continue;
    if (paintTick(frame, y, label, { line: alpha, text: alpha })) before = y;
  }
}

/** 그림 밖의 눈금은 그리지 않는다. 그렸으면 참이다. */
function paintTick(
  frame: Frame,
  y: number,
  label: string,
  alpha: { readonly line: number; readonly text: number }
): boolean {
  const { context, unit, colors, font, geometry } = frame;
  const { plot } = geometry;
  if (y < plot.y - 3 || y > plot.y + plot.height + 3) return false;
  context.globalAlpha = alpha.line;
  context.fillStyle = colors.grid;
  context.fillRect(plot.x - 6 * unit, Math.round(y), axisWidth(frame) + 12 * unit, 1);
  context.globalAlpha = alpha.text * (1 - floorCrosses(frame, y));
  writeText(
    context,
    label,
    { x: plot.x - TICK_GAP * unit, y },
    { font: font(500, 13), color: colors.soft, align: 'right' }
  );
  return true;
}
