/**
 * @module 책임: 지금 장면에 보이는 이름표와 그 진하기를 정한다. 재생하는 동안에는 하한과 방금 찍힌 내 값, 넓힌 장면에서는 낙찰과 다음 업체, 결과 장면에서는
 * 모두를 적는다. 자리와 글은 `labels`가 정한다.
 */
import type { Point, Rect } from '@/app/(workspace)/openings/_utils/brush';
import { clampTo, share } from '@/app/(workspace)/openings/_utils/easing';

import { acrossOf, dotsWidth, heightOf, type Frame } from './frame';
import { dotRadius } from './geometry';
import type { Label, LabelLine } from './label-parts';
import { pickedLabel, type GapLine, type SceneLabels } from './labels';
import type { Scenes } from './scenes';
import { bidAppears } from './timeline';

export interface ShownLabel {
  readonly label: Label;
  readonly alpha: number;
}

export interface ShownLabels {
  readonly labels: readonly ShownLabel[];
  readonly gap: (GapLine & { readonly alpha: number }) | null;
}

/** 내 값의 이름은 넣은 순간부터 잠깐만 보인다. 그 뒤에는 파란 점과 명단의 파란 행이 남는다. 낙찰을 모르는 공고는 하한 단계가 끝이라 그때 다시 적는다. */
const MY_NAME = { from: 60, fade: 140, until: 1_700, leave: 200 };
const ZOOMED_FROM = 0.82;
const RESULT_FROM = 0.86;

export function shownLabels(frame: Frame, scenes: Scenes): ShownLabels {
  const alpha = resultShown(frame);
  const result = alpha > 0 ? scenes.labelsIn('result') : null;
  const labels = [
    ...whilePlaying(frame, scenes),
    ...whileZoomed(frame, scenes),
    ...(result === null ? [] : allOf(result).map((label) => ({ label, alpha }))),
    ...pickedIn(frame, scenes)
  ];
  const gap = result?.gap ?? null;
  return {
    labels: labels.filter((shown) => shown.alpha > 0),
    gap: gap === null ? null : { ...gap, alpha }
  };
}

export const resultShown = ({ shot, appeared }: Frame): number =>
  appeared * share((shot.settled - RESULT_FROM) / (1 - RESULT_FROM));

const allOf = ({ floor, labels, gap }: SceneLabels): readonly Label[] => [
  ...(gap?.label ? [gap.label] : []),
  floor,
  ...labels
];

function whilePlaying(frame: Frame, scenes: Scenes): readonly ShownLabel[] {
  const { shot, timeline, appeared } = frame;
  if (shot.settled > 0 || shot.time > timeline.awardStart + 600) return [];
  const alpha = appeared * (1 - share(shot.zoom * 5));
  if (alpha <= 0) return [];
  const { floor, labels } = scenes.labelsIn('playing');
  return [
    { label: floor, alpha: alpha * share((shot.line - 0.3) / 0.5) },
    ...labels
      .filter(({ key }) => key === 'mine')
      .map((label) => ({ label, alpha: alpha * myNameShown(frame) }))
  ];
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

function whileZoomed(frame: Frame, scenes: Scenes): readonly ShownLabel[] {
  const { shot, timeline, appeared } = frame;
  if (shot.zoom <= ZOOMED_FROM || shot.time > timeline.pullBack + 100) return [];
  const alpha = appeared * share((shot.zoom - ZOOMED_FROM) / (1 - ZOOMED_FROM));
  const { floor, labels } = scenes.labelsIn('zoomed');
  // 낙찰 고리가 퍼진 뒤에 누가 얼마로 받았는지 적는다.
  const told = share((shot.time - timeline.awardRing - 100) / 300);
  return [
    { label: floor, alpha },
    ...labels.map((label) => ({ label, alpha: alpha * (label.key === 'mine' ? 1 : told) }))
  ];
}

/** 명단에서 고른 업체다. 이미 이름표가 있거나 아직 찍히지 않았거나 넓히는 동안에는 적지 않는다. */
function pickedIn(frame: Frame, scenes: Scenes): readonly ShownLabel[] {
  const { context, unit, font, replay, geometry, shot, timeline, pickedId, appeared } = frame;
  const { bids, winner, mine, floor } = replay;
  const bid = bids.find(({ id }) => id === pickedId);
  if (bid === undefined || shot.zoom > 0) return [];
  if (shot.time < bidAppears(timeline, bids.length, bid.turn)) return [];
  const inResult = shot.settled > 0;
  const top = bid === mine?.top;
  if (inResult ? bid === winner || top : top && myNameShown(frame) > 0) return [];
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
  return label === null ? [] : [{ label, alpha: appeared }];
}

export interface PlacedLine extends Rect {
  readonly line: LabelLine;
}

/** 이름표의 줄마다 글이 서는 자리다. */
export function placedLines({ lines, x, y, width, alignRight }: Label): readonly PlacedLine[] {
  let top = y;
  return lines.map((line) => {
    const placed = {
      line,
      x: alignRight ? x + width - line.width : x,
      y: top,
      width: line.width,
      height: line.height
    };
    top += line.height;
    return placed;
  });
}

/** 줄의 높이에는 글자 위아래의 빈 곳이 들어 있다. */
const AROUND = 4;

/**
 * 이름표의 글에 닿는 점을 얼마나 거둘지 셈한다. 1이면 그리지 않는다. 글 뒤로 점의 조각이 비치면 글을 읽기 어렵다.
 */
export function behindText({ labels }: ShownLabels, unit: number) {
  const texts = labels.flatMap(({ label, alpha }) =>
    placedLines(label).map((line) => ({
      alpha,
      left: line.x,
      right: line.x + line.width,
      top: line.y + AROUND * unit,
      bottom: line.y + line.height - AROUND * unit
    }))
  );
  return ({ x, y, radius }: Point & { readonly radius: number }): number =>
    texts.reduce((most, { alpha, left, right, top, bottom }) => {
      const away = Math.hypot(x - clampTo(x, left, right), y - clampTo(y, top, bottom));
      return away < radius + unit ? Math.max(most, alpha) : most;
    }, 0);
}
