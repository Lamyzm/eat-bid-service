/** @module 책임: 하한선을 긋고, 그 아래를 어둡게 덮어 하한미달을 가라앉힌다. 하루 그림에서 여는 동안에는 줄에 있던 하한선이 무대의 하한선으로 넓어진다. */
import { between, clampTo } from '@/app/(workspace)/openings/_utils/easing';

import { axisWidth, heightOf, type Frame } from './frame';
import { PLANNED_LEFT } from './paint-planned';

const THICK = 3;
const COVER = 0.42;

export function paintFloor(frame: Frame): void {
  const { context, unit, colors, geometry, replay, shot, appeared } = frame;
  if (shot.line <= 0) return;
  const { plot } = geometry;
  const { from, to, y, moving } = lineOf(frame);
  if (shot.sunk > 0) {
    context.globalAlpha = appeared * shot.sunk * COVER;
    context.fillStyle = colors.sink;
    context.fillRect(
      plot.x - 6 * unit,
      y,
      axisWidth(frame) + 14 * unit,
      Math.max(0, plot.y + plot.height + 12 * unit - y)
    );
  }
  context.globalAlpha = moving ? 1 : appeared;
  context.fillStyle = colors.ink;
  const start =
    replay.draw === null ? between(from, plot.x - 6 * unit, Math.min(1, shot.zoom * 3)) : from;
  context.fillRect(start, y - (THICK / 2) * unit, Math.max(0, to - start), THICK * unit);
}

function lineOf(frame: Frame) {
  const { unit, geometry, replay, shot, opening } = frame;
  const { plot, drawEdge } = geometry;
  const floor = replay.floor.rate.percent;
  // 번호 칸이 비켜나면 선도 그림 쪽으로 물러난다.
  const from =
    replay.draw === null
      ? PLANNED_LEFT * unit
      : between(drawEdge - 62 * unit, plot.x - 6 * unit, shot.drawGone);
  const end = plot.x + axisWidth(frame) + 8 * unit;
  const y = clampTo(heightOf(frame, floor), plot.y - 2, plot.y + plot.height + 2);
  if (opening === null || opening.day === null)
    return { from, to: between(from, end, shot.line), y, moving: false };
  const { mix, lane, day } = opening;
  return {
    from: between(lane.x, from, mix),
    to: between(lane.x + lane.width, end, mix),
    y: between(day.heightOf(floor), y, mix),
    moving: true
  };
}
