/** @module 책임: 지금 보이는 이름표와 내 값에서 낙찰까지의 선을 그린다. 무엇이 얼마나 진하게 보이는지는 `shown-labels`가 정한다. */
import { strokeLine, writeText } from '@/app/(workspace)/openings/_utils/brush';

import type { Frame, ReplayColors } from './frame';
import type { Label, LabelTone } from './label-parts';
import { leadOf } from './label-place';
import { placedLines, type ShownLabel, type ShownLabels } from './shown-labels';

const TONES = {
  ink: 'ink',
  award: 'awardText',
  mine: 'mineText',
  recommended: 'recommendedText'
} as const satisfies Record<LabelTone, keyof ReplayColors>;

export function paintLabels(frame: Frame, { labels, gap }: ShownLabels): void {
  if (gap !== null) paintGap(frame, gap);
  for (const shown of labels) paintLabel(frame, shown);
}

function paintGap(frame: Frame, { x, from, to, alpha }: NonNullable<ShownLabels['gap']>): void {
  const { context, unit, colors } = frame;
  const line = { width: 1.8 * unit, color: colors.mine };
  context.globalAlpha = alpha;
  const start = from + Math.sign(to - from) * 8 * unit;
  strokeLine(context, { x, y: start }, { x, y: to }, line);
  strokeLine(context, { x: x - 5 * unit, y: to }, { x: x + 5 * unit, y: to }, line);
}

function paintLabel(frame: Frame, { label, alpha }: ShownLabel): void {
  const { context, unit, colors } = frame;
  const color = colors[TONES[label.tone]];
  const halo = { width: 5 * unit, color: colors.ground };
  paintLead(frame, label, alpha * 0.6, color);
  context.globalAlpha = alpha;
  for (const { line, x, y, height } of placedLines(label)) {
    const middle = y + height / 2;
    writeText(context, line.text, { x, y: middle }, { font: line.font, color, halo });
    if (line.value !== null)
      writeText(
        context,
        line.value,
        { x: x + line.valueAt, y: middle },
        { font: line.valueFont, color, halo }
      );
  }
}

function paintLead({ context, unit }: Frame, label: Label, alpha: number, color: string): void {
  const lead = leadOf(label, label.from, unit);
  if (lead === null) return;
  context.globalAlpha = alpha;
  strokeLine(context, lead.start, lead.end, { width: 1.2 * unit, color });
}
