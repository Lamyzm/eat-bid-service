/**
 * @module 책임: 이름표를 지금 장면에 맞춰 나타내고 거둔다. 재생하는 동안에는 하한과 방금 찍힌 내 값, 넓힌 장면에서는 낙찰과 다음 업체, 결과 장면에서는 모두를
 * 적는다. 자리와 글은 `labels`가 정한다.
 */
import { strokeLine, writeText } from '@/app/(workspace)/openings/_utils/brush';
import { clampTo, share } from '@/app/(workspace)/openings/_utils/easing';

import { acrossOf, dotsWidth, heightOf, type Frame, type ReplayColors } from './frame';
import { dotRadius } from './geometry';
import type { Label, LabelTone } from './label-parts';
import { pickedLabel, type GapLine } from './labels';
import type { Scenes } from './scenes';
import { bidAppears } from './timeline';

const TONES = {
  ink: 'ink',
  award: 'awardText',
  mine: 'mineText',
  recommended: 'recommendedText'
} as const satisfies Record<LabelTone, keyof ReplayColors>;

/** 내 값의 이름은 넣은 순간부터 잠깐만 보인다. 그 뒤에는 파란 점과 명단의 파란 행이 남는다. 낙찰을 모르는 공고는 하한 단계가 끝이라 그때 다시 적는다. */
const MY_NAME = { from: 60, fade: 140, until: 1_700, leave: 200 };
const ZOOMED_FROM = 0.82;
const RESULT_FROM = 0.86;

export function paintLabels(frame: Frame, scenes: Scenes): void {
  paintPlaying(frame, scenes);
  paintZoomed(frame, scenes);
  paintResult(frame, scenes);
  paintPicked(frame, scenes);
}

function paintPlaying(frame: Frame, scenes: Scenes): void {
  const { shot, timeline, appeared } = frame;
  if (shot.settled > 0 || shot.time > timeline.awardStart + 600) return;
  const alpha = appeared * (1 - share(shot.zoom * 5));
  if (alpha <= 0) return;
  const { floor, labels } = scenes.labelsIn('playing');
  paintLabel(frame, floor, alpha * share((shot.line - 0.3) / 0.5));
  for (const label of labels)
    if (label.key === 'mine') paintLabel(frame, label, alpha * myNameShown(frame));
}

function myNameShown({ replay: { mine, bids, winner }, shot, timeline }: Frame): number {
  if (mine === null || shot.settled > 0) return 0;
  if (winner === null && shot.sunk > 0) return shot.sunk;
  const landed = bidAppears(timeline, bids.length, mine.top.turn);
  return (
    share((shot.time - landed - MY_NAME.from) / MY_NAME.fade) *
    share((landed + MY_NAME.until - shot.time) / MY_NAME.leave)
  );
}

function paintZoomed(frame: Frame, scenes: Scenes): void {
  const { shot, timeline, appeared } = frame;
  if (shot.zoom <= ZOOMED_FROM || shot.time > timeline.pullBack + 100) return;
  const alpha = appeared * share((shot.zoom - ZOOMED_FROM) / (1 - ZOOMED_FROM));
  const { floor, labels } = scenes.labelsIn('zoomed');
  paintLabel(frame, floor, alpha);
  // 낙찰 고리가 퍼진 뒤에 누가 얼마로 받았는지 적는다.
  const told = share((shot.time - timeline.awardRing - 100) / 300);
  for (const label of labels) paintLabel(frame, label, alpha * (label.key === 'mine' ? 1 : told));
}

export const resultShown = ({ shot, appeared }: Frame): number =>
  appeared * share((shot.settled - RESULT_FROM) / (1 - RESULT_FROM));

function paintResult(frame: Frame, scenes: Scenes): void {
  const alpha = resultShown(frame);
  if (alpha <= 0) return;
  const { floor, labels, gap } = scenes.labelsIn('result');
  if (gap !== null) paintGap(frame, gap, alpha);
  paintLabel(frame, floor, alpha);
  for (const label of labels) paintLabel(frame, label, alpha);
}

function paintGap(frame: Frame, { x, from, to, label }: GapLine, alpha: number): void {
  const { context, unit, colors } = frame;
  const line = { width: 1.8 * unit, color: colors.mine };
  context.globalAlpha = alpha;
  const start = from + Math.sign(to - from) * 8 * unit;
  strokeLine(context, { x, y: start }, { x, y: to }, line);
  strokeLine(context, { x: x - 5 * unit, y: to }, { x: x + 5 * unit, y: to }, line);
  if (label !== null) paintLabel(frame, label, alpha);
}

/** 명단에서 고른 업체다. 이미 이름표가 있거나 아직 찍히지 않았거나 넓히는 동안에는 적지 않는다. */
function paintPicked(frame: Frame, scenes: Scenes): void {
  const { context, unit, font, replay, geometry, shot, timeline, pickedId, appeared } = frame;
  const { bids, winner, mine, floor } = replay;
  const bid = bids.find(({ id }) => id === pickedId);
  if (bid === undefined || shot.zoom > 0) return;
  if (shot.time < bidAppears(timeline, bids.length, bid.turn)) return;
  const inResult = shot.settled > 0;
  const top = bid === mine?.top;
  if (inResult ? bid === winner || top : top && myNameShown(frame) > 0) return;
  const width = dotsWidth(frame);
  const label = pickedLabel(
    bid,
    {
      x: acrossOf(frame, width, bid.turn),
      y: heightOf(frame, bid.rate.percent),
      radius: dotRadius(bids.length, width, geometry.unit) + 7 * unit
    },
    inResult || shot.line > 0.3 ? heightOf(frame, floor.rate.percent) : null,
    scenes.labelsIn(inResult ? 'result' : 'playing'),
    {
      font,
      measure: (text, face) => {
        context.font = face;
        return context.measureText(text).width;
      }
    }
  );
  if (label !== null) paintLabel(frame, label, appeared);
}

function paintLabel(frame: Frame, label: Label, alpha: number): void {
  if (alpha <= 0) return;
  const { context, unit, colors } = frame;
  const color = colors[TONES[label.tone]];
  const halo = { width: 5 * unit, color: colors.ground };
  paintLead(frame, label, alpha * 0.6, color);
  context.globalAlpha = alpha;
  let y = label.y;
  for (const line of label.lines) {
    const x = label.alignRight ? label.x + label.width - line.width : label.x;
    const middle = y + line.height / 2;
    writeText(context, line.text, { x, y: middle }, { font: line.font, color, halo });
    if (line.value !== null)
      writeText(
        context,
        line.value,
        { x: x + line.valueAt, y: middle },
        { font: line.valueFont, color, halo }
      );
    y += line.height;
  }
}

/** 이름표가 점에서 떨어져 서면 가는 선으로 잇는다. */
function paintLead({ context, unit }: Frame, label: Label, alpha: number, color: string): void {
  const { from } = label;
  const end = {
    x: clampTo(from.x, label.x, label.x + label.width),
    y: clampTo(from.y, label.y + 3 * unit, label.y + label.height - 3 * unit)
  };
  const far = Math.hypot(end.x - from.x, end.y - from.y);
  if (far <= from.radius + 9 * unit) return;
  const across = (end.x - from.x) / far;
  const down = (end.y - from.y) / far;
  context.globalAlpha = alpha;
  strokeLine(
    context,
    { x: from.x + across * from.radius, y: from.y + down * from.radius },
    { x: end.x - across * 3 * unit, y: end.y - down * 3 * unit },
    { width: 1.2 * unit, color }
  );
}
