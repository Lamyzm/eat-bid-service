/**
 * @module 책임: 하루 그림을 그리는 한순간의 값 — 자리, 색, 글꼴, 두 눈금 사이의 어디쯤인가 — 과 그 순간의 높이를 정한다. 붓을 쓰는 파일들이 같은 값을 읽는다.
 */
import type { FontOf } from '@/app/(workspace)/openings/_utils/brush';
import { floorScale, gapScale } from '@/app/(workspace)/openings/_utils/scale';
import type { Canvas } from '@/shared/ui/plot/canvas';

import type { Lane } from './lanes';
import type { Layout } from './layout';

const COLOR_TOKENS = {
  panel: '--eb-panel',
  edge: '--eb-tile-grey-line',
  grid: '--eb-day-grid',
  lane: '--eb-day-lane',
  above: '--eb-day-above',
  below: '--eb-day-below',
  ink: '--eb-ink-1',
  soft: '--eb-ink-2',
  award: '--eb-day-won',
  awardText: '--eb-caution',
  mine: '--eb-plot-mine',
  mineText: '--eb-plot-mine-ink',
  recommended: '--eb-plot-k2'
} as const;

export type DayColors = Readonly<Record<keyof typeof COLOR_TOKENS, string>>;

export interface Stage {
  readonly context: CanvasRenderingContext2D;
  readonly layout: Layout;
  readonly colors: DayColors;
  readonly font: FontOf;
  /** 0이면 기초금액 대비 %, 1이면 하한과의 차이다. 순서를 바꾸는 동안에는 그 사이다. */
  readonly scaleMix: number;
  /** 줄 아래에 비워 둔 높이가 순서마다 달라 옮기는 동안 함께 움직인다. */
  readonly plotBottom: number;
  /** 점이 넣은 순서대로 옆으로 펴진 정도다. 0이면 모두 줄 가운데에 있다. */
  readonly spreadMix: number;
  readonly xOf: (index: number) => number;
}

export function dayColors(color: Canvas['color']): DayColors {
  return Object.fromEntries(
    Object.entries(COLOR_TOKENS).map(([name, token]) => [name, color(token)])
  ) as DayColors;
}

/** @param at 눈금이 정한 자리다. 0이 맨 위, 1이 맨 아래다. */
export function heightAt({ layout, plotBottom }: Stage, at: number): number {
  return layout.plotTop + at * (plotBottom - layout.plotTop);
}

export function heightOf(stage: Stage, lane: Lane, gap: number): number {
  const { scaleMix } = stage;
  if (scaleMix <= 0) return heightAt(stage, floorScale(lane.group, lane.floor + gap));
  if (scaleMix >= 1) return heightAt(stage, gapScale(gap));
  const [from, to] = [floorScale(lane.group, lane.floor + gap), gapScale(gap)];
  return heightAt(stage, from + (to - from) * scaleMix);
}
