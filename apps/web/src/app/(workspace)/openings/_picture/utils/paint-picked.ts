/** @module 책임: 고른 공고 하나를 두드러지게 한다: 점 아래의 테 두른 띠, 아주 좁은 줄의 세로선, 줄 위의 학교 이름표. */
import { roundBox, textWidth, writeText, type Rect } from './brush';
import { hasLanes } from './layout';
import { laneRect } from './paint-boxes';
import type { Stage } from './stage';

/** 줄이 이보다 좁으면 띠 대신 세로선을 긋는다. */
export const BAND_WIDTH = 3;
const TAG = { top: 24, height: 26, pad: 13, arrow: 12, margin: 14 };

const TAG_FONT = [700, 14] as const;

/** 이름표는 그림 안에서만 움직이고, 끝에 닿으면 안쪽으로 붙는다. */
export function tagRect({ context, layout, font, xOf }: Stage, index: number): Rect | null {
  const lane = layout.lanes[index];
  if (lane === undefined) return null;
  const { unit, width: whole, top } = layout;
  const name = textWidth(context, lane.item.notice.school, font(...TAG_FONT));
  const width = name + (2 * TAG.pad + TAG.arrow) * unit;
  const margin = TAG.margin * unit;
  return {
    x: Math.min(whole - width - margin, Math.max(margin, xOf(index) - width / 2)),
    y: top + TAG.top * unit,
    width,
    height: TAG.height * unit
  };
}

export function paintBand(stage: Stage, index: number, alpha: number): void {
  const { context, layout, colors, xOf } = stage;
  const { unit, pitch } = layout;
  if (alpha <= 0 || layout.lanes[index] === undefined || pitch < BAND_WIDTH * unit) return;
  const wide = hasLanes(layout);
  const width = (wide ? layout.laneWidth : pitch) + 3 * unit;
  const { y, height } = laneRect(stage, xOf(index));
  context.save();
  context.globalAlpha = alpha;
  roundBox(context, {
    x: xOf(index) - width / 2,
    y: y - 1.5 * unit,
    width,
    height: height + 3 * unit,
    radius: Math.min(width / 2, 8 * unit)
  });
  context.fillStyle = colors.panel;
  context.fill();
  context.lineWidth = (wide ? 2 : 1.4) * unit;
  context.strokeStyle = colors.ink;
  context.stroke();
  context.restore();
}

export function paintTag(stage: Stage, index: number, alpha: number): void {
  const { context, layout, colors, font, xOf } = stage;
  const lane = layout.lanes[index];
  const rect = tagRect(stage, index);
  if (alpha <= 0 || lane === undefined || rect === null) return;
  const { unit } = layout;
  const at = xOf(index);
  context.save();
  context.globalAlpha = alpha;
  context.fillStyle = colors.ink;
  if (layout.pitch < BAND_WIDTH * unit) {
    const { y, height } = laneRect(stage, at);
    context.fillRect(at - 0.6 * unit, y, 1.2 * unit, height + 7 * unit);
  }
  roundBox(context, { ...rect, radius: 9 * unit });
  context.fill();
  const tip = Math.min(rect.x + rect.width - 12 * unit, Math.max(rect.x + 12 * unit, at));
  const under = rect.y + rect.height;
  context.beginPath();
  context.moveTo(tip - 5 * unit, under - 1);
  context.lineTo(tip + 5 * unit, under - 1);
  context.lineTo(tip, under + 4 * unit);
  context.fill();
  const middle = rect.y + rect.height / 2;
  writeText(
    context,
    lane.item.notice.school,
    { x: rect.x + TAG.pad * unit, y: middle + 0.5 },
    { font: font(...TAG_FONT), color: colors.panel }
  );
  const arrow = rect.x + rect.width - 14 * unit;
  context.beginPath();
  context.moveTo(arrow - 3 * unit, middle - 4.5 * unit);
  context.lineTo(arrow + 1.5 * unit, middle);
  context.lineTo(arrow - 3 * unit, middle + 4.5 * unit);
  context.lineWidth = 2 * unit;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.strokeStyle = colors.panel;
  context.stroke();
  context.restore();
}
