/**
 * @module 책임: 공고마다의 표시 — 다른 업체, 하한, eatbid 추천, 내 값, 낙찰 — 를 그 차례로 겹쳐 그린다. 같은 색을 한 번에 칠해 공고가 많은 날에도 붓을
 * 적게 바꾼다.
 */
import { easeOut } from '@/app/(workspace)/openings/_utils/easing';

import { fillDiamond, fillDisc, fillPill } from '@/app/(workspace)/openings/_utils/brush';
import type { Crowd, Lane } from './lanes';
import { hasLanes, isSpread, type Layout } from './layout';
import { paintLane } from './paint-boxes';
import { heightOf, type Stage } from './stage';

/** 공고가 이보다 많으면 점이 한 덩이로 보이지 않게 옅게 칠하고 표시를 줄인다. */
export const CROWDED_NOTICES = 900;

/** 처음 나타날 때 그 줄이 얼마나 나왔는가다(0~1). 다 나왔으면 1이다. */
export type Appearance = (index: number) => number;

/** 처음에는 하한에서 이만큼 떨어진 곳에서 제자리로 모인다. */
const RISE = { distance: 46, stretch: 1.25 };
/** 하한선은 점이 모이기 시작한 뒤에 나온다. */
const FLOOR_APPEARS = 0.55;

/** 줄이 좁은 날 다른 업체 막대의 짙기다. */
const NARROW_ALPHA = { above: 0.62, below: 0.95 };

/** 낙찰받은 내 값의 동그라미는 이만큼 더 크다. */
const WON_LARGER = 1.5;

type Points = number[];
interface Batch {
  readonly above: Points;
  readonly below: Points;
  readonly floor: Points;
  readonly award: Points;
  readonly mine: Points;
  readonly mineWon: Points;
  readonly recommended: Points;
}

const settled: Appearance = () => 1;

export function paintMarks(
  stage: Stage,
  { appearance = settled, lanes = true }: { appearance?: Appearance; lanes?: boolean } = {}
): void {
  const batch: Batch = {
    above: [],
    below: [],
    floor: [],
    award: [],
    mine: [],
    mineWon: [],
    recommended: []
  };
  stage.layout.lanes.forEach((lane, index) => {
    const appeared = appearance(index);
    if (appeared <= 0) return;
    const x = stage.xOf(index);
    if (lanes) paintLane(stage, x, easeOut(appeared));
    collect(stage, lane, { x, appeared }, batch);
  });
  const sizes = sizesOf(stage);
  paintCrowd(stage, batch.below, stage.colors.below, sizes.crowdAlpha ?? NARROW_ALPHA.below);
  paintCrowd(stage, batch.above, stage.colors.above, sizes.crowdAlpha ?? NARROW_ALPHA.above);
  paintFloor(stage, batch.floor, sizes.floor);
  paintOwn(stage, batch, sizes);
}

function collect(
  stage: Stage,
  lane: Lane,
  { x, appeared }: { readonly x: number; readonly appeared: number },
  batch: Batch
): void {
  const { unit, laneWidth } = stage.layout;
  const floor = heightOf(stage, lane, 0);
  const eased = easeOut(appeared);
  const settle = (height: number) => {
    if (eased >= 1) return height;
    const from =
      floor +
      (height < floor ? -RISE.distance : RISE.distance) * unit +
      (height - floor) * RISE.stretch;
    return from + (height - from) * eased;
  };
  const put = (points: Points, gap: number, along: number) =>
    points.push(x + along * laneWidth * stage.spreadMix, settle(heightOf(stage, lane, gap)));
  const crowd = (points: Points, { gaps, along }: Crowd) =>
    gaps.forEach((gap, index) => put(points, gap, along?.[index] ?? 0));
  if (appeared > FLOOR_APPEARS) batch.floor.push(x, floor);
  crowd(batch.above, lane.above);
  crowd(batch.below, lane.below);
  put(batch.award, lane.award.gap, lane.award.along);
  for (const { gap, along, won } of lane.mine) put(won ? batch.mineWon : batch.mine, gap, along);
  if (lane.recommended !== null) put(batch.recommended, lane.recommended, 0);
}

function eachPoint(points: Points, paint: (x: number, y: number) => void): void {
  for (let i = 0; i < points.length; i += 2) paint(points[i] ?? 0, points[i + 1] ?? 0);
}

/** 다른 업체의 표시 하나의 크기다. 줄이 넓으면 점, 좁으면 가로 막대다. */
export function crowdMark(layout: Layout): { readonly width: number; readonly height: number } {
  const { unit, pitch, laneWidth } = layout;
  if (isSpread(layout)) {
    const dot = (laneWidth >= 150 * unit ? 7.4 : 6) * unit;
    return { width: dot, height: dot };
  }
  if (hasLanes(layout))
    return { width: laneWidth * 0.74, height: (pitch >= 12 * unit ? 2.6 : 2.2) * unit };
  return {
    width: Math.max(0.7, Math.min(pitch * 0.78, 5.5 * unit)),
    height: Math.max(1.2, Math.min(2.2, pitch)) * unit
  };
}

/** 줄이 아주 좁으면 둥근 끝이 보이지 않아 네모로, 막대끼리 겹치는 곳이 드러나게 옅게 칠한다. */
function paintCrowd(stage: Stage, points: Points, color: string, alpha: number): void {
  const { context, layout } = stage;
  const { width, height } = crowdMark(layout);
  context.fillStyle = color;
  if (hasLanes(layout)) {
    context.beginPath();
    eachPoint(points, (x, y) =>
      context.roundRect(x - width / 2, y - height / 2, width, height, height / 2)
    );
    context.fill();
  } else {
    context.globalAlpha = alpha;
    eachPoint(points, (x, y) => context.fillRect(x - width / 2, y - height / 2, width, height));
    context.globalAlpha = 1;
  }
}

function paintFloor(stage: Stage, points: Points, height: number): void {
  const { context, layout, colors } = stage;
  if (isSpread(layout)) {
    eachPoint(points, (x, y) =>
      fillPill(context, { x, y, width: layout.laneWidth, height }, colors.ink)
    );
    return;
  }
  context.fillStyle = colors.ink;
  const width = Math.max(layout.pitch + 0.6, 1.4);
  eachPoint(points, (x, y) => context.fillRect(x - width / 2, y - height / 2, width, height));
}

interface Sizes {
  /** 공고가 많은 날에만 있다. */
  readonly crowdAlpha: number | null;
  readonly floor: number;
  readonly mine: number;
  readonly mineRing: number;
  readonly recommended: number;
  readonly recommendedRing: number;
  readonly award: { readonly width: number; readonly height: number };
}

/** 낙찰 막대는 내 동그라미보다 넓고 얇아 같은 자리에 와도 둘 다 보인다. */
function sizesOf({ layout }: Stage): Sizes {
  const { unit, laneWidth, lanes } = layout;
  const pitch = layout.pitch / unit;
  const scaled = (sizes: Sizes): Sizes => ({
    crowdAlpha: sizes.crowdAlpha,
    floor: sizes.floor * unit,
    mine: sizes.mine * unit,
    mineRing: sizes.mineRing * unit,
    recommended: sizes.recommended * unit,
    recommendedRing: sizes.recommendedRing * unit,
    award: { width: sizes.award.width * unit, height: sizes.award.height * unit }
  });
  if (isSpread(layout) || pitch >= 12)
    return scaled({
      crowdAlpha: null,
      floor: 4,
      mine: 6,
      mineRing: 1.6,
      recommended: 7.2,
      recommendedRing: 1.6,
      award: isSpread(layout)
        ? { width: 22, height: 6.5 }
        : { width: laneWidth / unit + 2, height: 5 }
    });
  if (lanes.length > CROWDED_NOTICES)
    return scaled({
      crowdAlpha: 0.45,
      floor: 2.6,
      mine: 2.2,
      mineRing: 0.8 / unit,
      recommended: 3.6,
      recommendedRing: 0,
      award: { width: 2.6, height: 2.6 }
    });
  if (pitch >= 6)
    return scaled({
      crowdAlpha: null,
      floor: 3.2,
      mine: 4.4,
      mineRing: 1.6,
      recommended: 5.28,
      recommendedRing: 1.6,
      award: { width: laneWidth / unit + 2, height: 4.2 }
    });
  return scaled({
    crowdAlpha: null,
    floor: 3.2,
    mine: 3.4,
    mineRing: 1.6,
    recommended: Math.max(3.6, 1.2 * Math.max(2, Math.min(3.4, pitch * 0.75))),
    recommendedRing: 0,
    award: { width: Math.max(pitch + 1.4, 4.4), height: 3.4 }
  });
}

function paintOwn({ context, colors, layout }: Stage, batch: Batch, sizes: Sizes): void {
  const ring = (width: number) => ({ width, color: colors.panel });
  eachPoint(batch.recommended, (x, y) =>
    fillDiamond(
      context,
      { x, y, radius: sizes.recommended },
      colors.recommended,
      ring(sizes.recommendedRing)
    )
  );
  eachPoint(batch.mine, (x, y) =>
    fillDisc(context, { x, y, radius: sizes.mine }, colors.mine, ring(sizes.mineRing))
  );
  eachPoint(batch.award, (x, y) => fillPill(context, { x, y, ...sizes.award }, colors.award));
  // 낙찰받은 내 값은 다른 낙찰 막대 위에 오고, 그 위에 낙찰 막대를 한 번 더 얹어 둘 다 보인다.
  eachPoint(batch.mineWon, (x, y) => {
    fillDisc(
      context,
      { x, y, radius: sizes.mine + WON_LARGER * layout.unit },
      colors.mine,
      ring(sizes.mineRing)
    );
    fillPill(context, { x, y, ...sizes.award }, colors.award);
  });
}
