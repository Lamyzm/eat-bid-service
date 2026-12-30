/**
 * @module 책임: 어두운 무대를 그리는 한순간의 값 — 붓, 색, 글꼴, 자리, 지금 장면, 고른 업체 — 을 한 묶음으로 갖고, 값과 넣은 차례가 서는 자리를 셈한다.
 */
import type { FontOf } from '@/app/(workspace)/openings/_utils/brush';
import type { Curtain } from '@/app/(workspace)/openings/_utils/curtain';
import { between, clampTo } from '@/app/(workspace)/openings/_utils/easing';
import { floorScale } from '@/app/(workspace)/openings/_utils/scale';
import type { Canvas } from '@/shared/ui/plot/canvas';

import { WHOLE, windowAt, type Geometry, type Window } from './geometry';
import type { Replay } from './replay-model';
import type { Shot } from './shot';
import type { Timeline } from './timeline';

const COLOR_TOKENS = {
  /** 무대가 넓어지는 동안 그 밖에 보이는 하루 그림의 바탕이다. */
  outside: '--eb-tile-grey',
  ground: '--eb-replay-ground',
  panel: '--eb-replay-panel',
  ink: '--eb-replay-ink',
  soft: '--eb-replay-soft',
  grid: '--eb-replay-grid',
  above: '--eb-replay-above',
  below: '--eb-replay-below',
  sink: '--eb-replay-sink',
  award: '--eb-replay-won',
  awardText: '--eb-replay-won-ink',
  mine: '--eb-replay-mine',
  mineText: '--eb-replay-mine-ink',
  recommended: '--eb-replay-recommended',
  recommendedText: '--eb-replay-recommended-ink',
  ball: '--eb-replay-ball',
  ballText: '--eb-replay-ball-ink',
  bar: '--eb-replay-bar',
  barLit: '--eb-replay-bar-lit',
  lead: '--eb-replay-lead'
} as const;

export type ReplayColors = Readonly<Record<keyof typeof COLOR_TOKENS, string>>;

export function replayColors(color: Canvas['color']): ReplayColors {
  return Object.fromEntries(
    Object.entries(COLOR_TOKENS).map(([name, token]) => [name, color(token)])
  ) as ReplayColors;
}

/** 줄에서 무대로 넓어지는 동안의 모습이다. `mix`는 무대까지 간 정도다. */
export interface Opening extends Curtain {
  readonly mix: number;
}

export interface Frame {
  readonly context: CanvasRenderingContext2D;
  readonly unit: number;
  readonly colors: ReplayColors;
  readonly font: FontOf;
  readonly replay: Replay;
  readonly timeline: Timeline;
  readonly geometry: Geometry;
  readonly shot: Shot;
  readonly window: Window;
  /** 다 열린 뒤에는 null이다. */
  readonly opening: Opening | null;
  /** 점을 뺀 나머지 — 눈금, 글, 번호 칸 — 가 나온 정도다. */
  readonly appeared: number;
  /** 명단에서 고른 업체다. */
  readonly pickedId: string | null;
}

export type FrameParts = Omit<Frame, 'window'>;

export const frameOf = (parts: FrameParts): Frame => ({
  ...parts,
  window: windowAt(parts.geometry, parts.replay.floor.axis, parts.shot.zoom)
});

/** 결과 장면에서는 오른쪽에 eatbid 추천이 설 자리를 비운다. */
const RECOMMENDED_ROOM = 42;

/** 업체들의 점이 나눠 쓰는 너비다. */
export function dotsWidth({ geometry, shot, replay, unit }: Frame): number {
  return between(geometry.plot.width, restDotsWidth(replay, geometry, unit), shot.settled);
}

export const restDotsWidth = (
  { recommended }: Replay,
  { restWidth }: Geometry,
  unit: number
): number => restWidth - (recommended === null ? 0 : RECOMMENDED_ROOM * unit);

/** 눈금선과 하한선의 너비다. */
export const axisWidth = ({ geometry, shot }: Frame): number =>
  between(geometry.plot.width, geometry.restWidth, shot.settled);

export const heightIn = ({ plot }: Geometry, axis: number, window: Window, percent: number) =>
  plot.y + ((floorScale(axis, percent) - window.from) / (window.to - window.from)) * plot.height;

export const heightOf = ({ geometry, replay, window }: Frame, percent: number): number =>
  heightIn(geometry, replay.floor.axis, window, percent);

/** @param at 눈금이 정한 자리다. 0이 맨 위, 1이 맨 아래다. */
export const heightAt = ({ geometry: { plot }, window }: Frame, at: number): number =>
  plot.y + ((at - window.from) / (window.to - window.from)) * plot.height;

/** 넓히지 않은 눈금에서 하한이 서는 높이다. 뽑힌 번호가 여기로 모인다. */
export const floorRest = ({ geometry, replay: { floor } }: Frame): number =>
  clampTo(
    heightIn(geometry, floor.axis, WHOLE, floor.rate.percent),
    geometry.plot.y,
    geometry.plot.y + geometry.plot.height
  );

export const acrossOf = ({ geometry, replay }: Frame, width: number, turn: number): number =>
  geometry.plot.x + ((turn + 0.5) / replay.bids.length) * width;
