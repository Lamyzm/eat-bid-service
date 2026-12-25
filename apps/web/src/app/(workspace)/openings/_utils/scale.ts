/**
 * @module 책임: 하루 그림과 다시 보기의 눈금 — 기초금액 대비 %와 하한과의 차이 — 에서 값이 서는 높이와 눈금 글을 정한다. 높이는 0(맨 위)부터 1(맨 아래)까지다.
 * 결과가 몰린 하한 둘레를 넓게 벌리고 멀리 떨어진 값은 끝줄에 모은다(PDR-0040 결정 4).
 */
import { MILLI_PER_POINT } from './base-percent';
import type { FloorGroup } from './opening-notice';

export interface Tick {
  readonly at: number;
  readonly label: string;
}

/** 하한율보다 이만큼 높거나 낮은 값까지 같은 간격으로 그린다. */
const REACH = 3;
/** 그 위부터 100%까지는 맨 위의 이만큼에 줄여 담는다. */
const CROWN = 0.14;
/** 그 아래의 값은 여기서 끊고 맨 아래 한 줄에 모은다. */
const FOOT = 0.955;
/** 끝 눈금과 글자가 겹치는 자리의 1%p 눈금은 쓰지 않는다. */
const TICK_ROOM = { above: 2.65, below: 2.8 };

/** @param group 눈금의 기준이 되는 하한율이다. 다시 보기는 84.245% 같은 하한율로도 부른다. */
export function floorScale(group: number, percent: number): number {
  const gap = percent - group;
  if (percent >= 100) return 0;
  if (gap >= REACH) return CROWN * (1 - (gap - REACH) / (100 - REACH - group));
  if (gap <= -REACH) return 1;
  return CROWN + ((REACH - gap) / (2 * REACH)) * (FOOT - CROWN);
}

export function floorTicks(group: number): readonly Tick[] {
  const near = Array.from({ length: 2 * REACH - 1 }, (_, index) => group - REACH + 1 + index)
    .filter((percent) => percent - group < TICK_ROOM.above && group - percent < TICK_ROOM.below)
    .map((percent) => ({ at: floorScale(group, percent), label: tickLabel(percent) }));
  return [
    { at: 0, label: '100% 이상' },
    { at: CROWN, label: tickLabel(group + REACH) },
    ...near,
    { at: 1, label: `${tickLabel(group - REACH)} 이하` }
  ];
}

/** 84.245 + 3처럼 딱 떨어지지 않는 수에 붙는 끝자리를 뗀다. */
const tickLabel = (percent: number): string => `${Number(percent.toFixed(3))}%`;

/** 하한과의 차이는 0.005%p부터 로그로 벌린다. 9%p를 넘으면 끝줄에 모은다. */
const NEAREST = 0.005;
const FARTHEST = 9;
const GAP_STEPS = [0.01, 0.1, 1, 5] as const;

export function gapScale(gap: number): number {
  const spread = Math.log1p(Math.abs(gap) / NEAREST) / Math.log1p(FARTHEST / NEAREST);
  return (1 - Math.sign(gap) * Math.min(1, spread)) / 2;
}

export const GAP_TICKS: readonly Tick[] = GAP_STEPS.flatMap((step) => [
  { at: gapScale(step), label: `+${step}%p` },
  { at: gapScale(-step), label: `\u2212${step}%p` }
]);

/** 상자의 눈금이다. 하한율로 나누지 않은 상자는 하한과의 차이를 쓴다. */
export const ticksOf = (group: FloorGroup | null): readonly Tick[] =>
  group === null ? GAP_TICKS : floorTicks(group);

export const pointsOf = (milli: number): number => milli / MILLI_PER_POINT;
