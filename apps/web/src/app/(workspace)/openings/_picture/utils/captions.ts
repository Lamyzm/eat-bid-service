/**
 * @module 책임: 하루 그림 안의 글 — 상자 제목, `하한`, `낙찰` — 이 놓일 자리를 정한다. 눈금 글자와 겹치지 않고, `낙찰`은 회색 점을 가장 적게 가리는 곳에
 * 둔다.
 */
import { formatCount } from '@/shared/lib/number-format';

import { textWidth } from '@/app/(workspace)/openings/_utils/brush';
import { isSpread, type Box } from './layout';
import { ticksOf } from '@/app/(workspace)/openings/_utils/scale';
import { heightAt, heightOf, type Stage } from './stage';

export interface Captions {
  readonly titles: readonly { readonly text: string; readonly x: number; readonly y: number }[];
  /** 상자마다 하나다. 공고가 없는 상자는 null이다. */
  readonly floors: readonly (FloorCaption | null)[];
  readonly awards: readonly { readonly x: number; readonly y: number; readonly width: number }[];
}

export interface FloorCaption {
  readonly x: number;
  readonly y: number;
  /** 첫 줄 왼쪽에 자리가 넉넉해 눈금 글자와 떨어져 있다. */
  readonly apart: boolean;
}

export const TITLE_FONT = { weight: 700, size: 15 } as const;
export const AWARD_FONT = { weight: 800, size: 15 } as const;
const TITLE_LEFT = 16;
/** 눈금 글자의 오른쪽 끝이다. */
export const TICK_RIGHT = 68;
/** 줄이 서기 시작하는 자리다. */
const PLOT_LEFT = 78;
/** 두 글이 이보다 가까우면 겹쳐 보인다. */
export const TEXT_GAP = 15;

const AWARD_WORD = '낙찰';
const AWARD_TRIES = 24;

export function captionsOf(stage: Stage): Captions {
  const { boxes, unit, top, sort } = stage.layout;
  return {
    titles: boxes
      .filter((box) => sort === 'bidders' || box.lanes.length > 0)
      .map((box) => ({
        text: titleOf(stage, box),
        x: box.x + TITLE_LEFT * unit,
        y: top + 14 * unit
      })),
    floors: boxes.map((box) => floorCaption(stage, box)),
    awards: boxes.flatMap((box) => awardCaption(stage, box) ?? [])
  };
}

/** 상자에 들어가는 가장 긴 제목이다. */
function titleOf({ context, font, layout: { unit } }: Stage, { group, lanes, width }: Box): string {
  if (group === null) return '하한과 차이';
  const short = `하한율 ${group}%`;
  const long = `${short} 공고 ${formatCount(lanes.length)}`;
  const face = font(TITLE_FONT.weight, TITLE_FONT.size);
  return textWidth(context, long, face) <= width - 2 * TITLE_LEFT * unit ? long : short;
}

function floorCaption(stage: Stage, box: Box): FloorCaption | null {
  const [first] = box.lanes;
  if (first === undefined) return null;
  const { unit, plotTop } = stage.layout;
  const { plotBottom } = stage;
  const edge = 4 * unit;
  const y = Math.min(plotBottom - edge, Math.max(plotTop + edge, heightOf(stage, first, 0)));
  if (box.laneStart - (box.x + PLOT_LEFT * unit) > 44 * unit)
    return { x: box.laneStart - 2 * unit, y, apart: true };
  const x = box.x + TICK_RIGHT * unit;
  if (box.group === null) return { x, y, apart: false };
  // 눈금을 지우지 않고 `하한`을 위아래로 비킨다.
  const ticks = ticksOf(box.group).map(({ at }) => heightAt(stage, at));
  const free = (height: number) =>
    height >= plotTop &&
    height <= plotBottom &&
    ticks.every((tick) => Math.abs(tick - height) >= (TEXT_GAP + 0.5) * unit);
  if (free(y)) return { x, y, apart: false };
  for (let step = 1; step < 26; step++) {
    const moved = [y - step * unit, y + step * unit].find(free);
    if (moved !== undefined) return { x, y: moved, apart: false };
  }
  return { x, y, apart: false };
}

function awardCaption(stage: Stage, box: Box): Captions['awards'][number] | null {
  const { context, font, layout } = stage;
  const { unit, pitch, plotTop } = layout;
  const { lanes } = box;
  if (lanes.length === 0) return null;
  const width = textWidth(context, AWARD_WORD, font(AWARD_FONT.weight, AWARD_FONT.size));
  const reach = Math.max(1, Math.ceil(width / 2 / pitch));
  let best: { readonly cost: number; readonly x: number; readonly y: number } | null = null;
  for (let turn = 0; turn < AWARD_TRIES; turn++) {
    const share = 0.06 + (0.88 * turn) / (AWARD_TRIES - 1);
    const index = Math.round(share * (lanes.length - 1));
    const lane = lanes[index];
    if (lane === undefined) continue;
    const x = centerOf(box, index, pitch) + lane.award.along * layout.laneWidth;
    const y = heightOf(stage, lane, lane.award.gap) - 19 * unit;
    const outside =
      x - width / 2 < box.x + PLOT_LEFT * unit ||
      x + width / 2 > box.x + box.width - 8 * unit ||
      y < plotTop + 6 * unit;
    if (outside) continue;
    const cost =
      Math.abs(lane.award.gap) * 30 +
      Math.abs(turn - AWARD_TRIES / 3) * 0.25 +
      covered(stage, box, { index, reach, x, y, width });
    if (best === null || cost < best.cost) best = { cost, x, y };
  }
  return best === null ? null : { x: best.x, y: best.y, width };
}

const centerOf = (box: Box, index: number, pitch: number) => box.laneStart + (index + 0.5) * pitch;

/** 글이 가릴 표시의 무게다. 낙찰과 내 값은 다른 업체보다 무겁다. */
const WEIGHT = { award: 14, mine: 20, crowd: 1 };

function covered(
  stage: Stage,
  box: Box,
  spot: {
    readonly index: number;
    readonly reach: number;
    readonly x: number;
    readonly y: number;
    readonly width: number;
  }
): number {
  const { layout } = stage;
  const { unit, pitch, laneWidth } = layout;
  const spread = isSpread(layout);
  let cost = 0;
  const from = Math.max(0, spot.index - spot.reach);
  box.lanes.slice(from, spot.index + spot.reach + 1).forEach((lane, offset) => {
    const center = centerOf(box, from + offset, pitch);
    const weigh = (gap: number, along: number, weight: number) => {
      const near =
        Math.abs(heightOf(stage, lane, gap) - spot.y) < 12 * unit &&
        (!spread || Math.abs(center + along * laneWidth - spot.x) < spot.width / 2 + 7 * unit);
      if (near) cost += weight;
    };
    for (const { gaps, along } of [lane.above, lane.below])
      gaps.forEach((gap, index) => weigh(gap, along?.[index] ?? 0, WEIGHT.crowd));
    for (const { gap, along } of lane.mine) weigh(gap, along, WEIGHT.mine);
    weigh(lane.award.gap, lane.award.along, WEIGHT.award);
  });
  return cost;
}
