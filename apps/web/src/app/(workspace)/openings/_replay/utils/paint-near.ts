/** @module 책임: 결과 장면의 `낙찰 근처` 칸을 그린다. 그림의 어느 높이를 넓힌 것인지 선 둘로 잇고, 행마다 표시와 이름과 원 차이를 적는다. */
import {
  fillDiamond,
  fillDisc,
  fillPill,
  roundBox,
  strokeLine,
  writeText,
  type Point
} from '@/app/(workspace)/openings/_utils/brush';

import { heightIn, type Frame, type ReplayColors } from './frame';
import { WHOLE } from './geometry';
import type { NearKind, NearPanel, NearRow } from './near-panel';
import { resultShown } from './shown-labels';

const COLUMNS = { mark: 24, text: 50 };
/** 붙어 있는 표시 가운데 낙찰이 맨 위에 보이게 나중에 그린다. */
const PAINT_ORDER = ['floor', 'recommended', 'compared', 'award'] as const satisfies NearKind[];

export function paintNear(frame: Frame, panel: NearPanel): void {
  const alpha = resultShown(frame);
  if (alpha <= 0) return;
  const { context, unit, colors, font } = frame;
  const { box, rows } = panel;
  paintFunnel(frame, panel, alpha * 0.55);
  context.globalAlpha = alpha;
  roundBox(context, { ...box, radius: 14 * unit });
  context.fillStyle = colors.panel;
  context.fill();
  writeText(
    context,
    '낙찰 근처',
    { x: box.x + 16 * unit, y: box.y + 21 * unit },
    { font: font(700, 15), color: colors.ink }
  );
  for (const row of rows) paintTie(frame, box.x, row, alpha * 0.7);
  context.globalAlpha = alpha;
  for (const kind of PAINT_ORDER)
    for (const row of rows) if (row.kind === kind) paintRow(frame, box.x, row);
}

function paintFunnel(frame: Frame, { box, low, high }: NearPanel, alpha: number): void {
  const { context, unit, colors, geometry, replay } = frame;
  const x = geometry.plot.x + geometry.restWidth + 6 * unit;
  const y = (percent: number) => heightIn(geometry, replay.floor.axis, WHOLE, percent);
  const line = { width: 1.2 * unit, color: colors.lead };
  context.globalAlpha = alpha;
  strokeLine(context, { x, y: y(high) - unit }, { x: box.x, y: box.y + 14 * unit }, line);
  strokeLine(
    context,
    { x, y: y(low) + unit },
    { x: box.x, y: box.y + box.height - 14 * unit },
    line
  );
}

/** 글끼리 벌리느라 표시에서 떨어진 글을 잇는다. */
function paintTie({ context, unit, colors }: Frame, x: number, row: NearRow, alpha: number): void {
  if (Math.abs(row.textY - row.markY) <= 5 * unit) return;
  context.globalAlpha = alpha;
  strokeLine(
    context,
    { x: x + (COLUMNS.mark + 14) * unit, y: row.markY },
    { x: x + (COLUMNS.text - 5) * unit, y: row.textY },
    { width: 1.2 * unit, color: textColor(row, colors) }
  );
}

function paintRow(frame: Frame, left: number, row: NearRow): void {
  const { context, unit, colors, font } = frame;
  const at = { x: left + COLUMNS.mark * unit, y: row.markY };
  if (row.beyond === null) paintMark(frame, row, at);
  else paintBeyond(frame, row, at);
  const x = left + COLUMNS.text * unit;
  const color = textColor(row, colors);
  writeText(context, row.name, { x, y: row.textY - 10 * unit }, { font: font(600, 13), color });
  writeText(context, row.amount, { x, y: row.textY + 9 * unit }, { font: font(800, 17), color });
}

function paintMark({ context, unit, colors }: Frame, row: NearRow, { x, y }: Point): void {
  const color = markColor(row, colors);
  switch (row.kind) {
    case 'floor':
      context.fillStyle = color;
      context.fillRect(x - 13 * unit, y - 1.5 * unit, 26 * unit, 3 * unit);
      return;
    case 'award':
      fillPill(context, { x, y, width: 23 * unit, height: 10 * unit }, colors.panel);
      fillPill(context, { x, y, width: 20 * unit, height: 7 * unit }, color);
      return;
    case 'recommended':
      fillDiamond(context, { x, y, radius: 8 * unit }, color, {
        width: 1.6 * unit,
        color: colors.panel
      });
      return;
    case 'compared':
      fillDisc(context, { x, y, radius: 6.5 * unit }, color, {
        width: 1.6 * unit,
        color: colors.panel
      });
  }
}

/** 이 칸의 범위 밖이라 방향만 세모로 가리킨다. */
function paintBeyond({ context, unit, colors }: Frame, row: NearRow, { x, y }: Point): void {
  const point = (row.beyond === 'above' ? -5 : 5) * unit;
  context.beginPath();
  context.moveTo(x - 6 * unit, y - point * 0.6);
  context.lineTo(x + 6 * unit, y - point * 0.6);
  context.lineTo(x, y + point);
  context.closePath();
  context.fillStyle = markColor(row, colors);
  context.fill();
}

function markColor({ kind, mine }: NearRow, colors: ReplayColors): string {
  if (kind === 'floor') return colors.ink;
  if (kind === 'award') return colors.award;
  if (kind === 'recommended') return colors.recommended;
  return mine ? colors.mine : colors.above;
}

function textColor({ kind, mine }: NearRow, colors: ReplayColors): string {
  if (kind === 'award') return colors.awardText;
  if (kind === 'recommended') return colors.recommendedText;
  return mine ? colors.mineText : colors.ink;
}
