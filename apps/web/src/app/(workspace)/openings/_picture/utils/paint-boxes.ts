/** @module 책임: 하루 그림의 바탕 — 상자, 눈금선, 공고마다의 줄 바탕 — 을 그린다. */
import { roundBox, type Rect } from './brush';
import { hasLanes, type Box } from './layout';
import { floorTicks, GAP_TICKS, type Tick } from './scale';
import { heightAt, type Stage } from './stage';

const BOX_RADIUS = 16;
const LANE = { over: 7, radius: 7 };
/** 눈금선은 눈금 글자 옆에서 시작해 상자 안쪽에서 끝난다. */
const GRID = { left: 74, right: 10 };

export const ticksOf = ({ group }: Box): readonly Tick[] =>
  group === null ? GAP_TICKS : floorTicks(group);

export function paintBoxes(stage: Stage, alpha: number): void {
  if (alpha <= 0) return;
  const { context, layout, colors } = stage;
  const { unit, top, bottom } = layout;
  context.save();
  context.globalAlpha = alpha;
  for (const box of layout.boxes) {
    roundBox(context, {
      x: box.x + 0.5,
      y: top + 0.5,
      width: box.width - 1,
      height: bottom - top - 1,
      radius: BOX_RADIUS * unit
    });
    context.fillStyle = colors.panel;
    context.fill();
    context.lineWidth = 1;
    context.strokeStyle = colors.edge;
    context.stroke();
    context.fillStyle = colors.grid;
    const left = box.x + GRID.left * unit;
    for (const { at } of ticksOf(box))
      context.fillRect(
        left,
        Math.round(heightAt(stage, at)),
        box.x + box.width - GRID.right * unit - left,
        1
      );
  }
  context.restore();
}

/** 줄 하나의 바탕이 차지하는 자리다. */
export function laneRect({ layout, plotBottom }: Stage, x: number): Rect {
  const over = LANE.over * layout.unit;
  return {
    x: x - layout.laneWidth / 2,
    y: layout.plotTop - over,
    width: layout.laneWidth,
    height: plotBottom - layout.plotTop + over
  };
}

export function paintLane(stage: Stage, x: number, alpha: number): void {
  const { context, layout, colors } = stage;
  if (!hasLanes(layout)) return;
  context.globalAlpha = alpha;
  roundBox(context, {
    ...laneRect(stage, x),
    radius: Math.min(layout.laneWidth / 2, LANE.radius * layout.unit)
  });
  context.fillStyle = colors.lane;
  context.fill();
  context.globalAlpha = 1;
}
