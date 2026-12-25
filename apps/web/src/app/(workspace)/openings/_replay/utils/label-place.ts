/**
 * @module 책임: 그림 안의 이름표가 설 자리를 찾는다. 점에서 가까우면서 다른 이름표와 주요 점을 덮지 않고, 회색 점을 적게 덮고, 하한선의 제 쪽에 남는 곳을 고른다.
 * 무엇이라고 적는지는 모른다.
 */
import type { Rect } from '@/app/(workspace)/openings/_utils/brush';
import { between, clampTo } from '@/app/(workspace)/openings/_utils/easing';

export interface Anchor {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  /** 점의 반지름이다. 이름표는 이만큼 떨어져 선다. */
  readonly radius: number;
  readonly width: number;
  readonly height: number;
  /** 되도록 점의 위나 아래에 선다. */
  readonly prefers?: 'above' | 'below';
  /** 점이 그림의 오른쪽 끝에 있어 왼쪽에 서는 편이 낫다. */
  readonly leftFirst?: boolean;
  /** 이 높이 위에만, 또는 아래에만 선다. 하한선의 제 쪽이다. */
  readonly within?: { readonly above: number } | { readonly below: number };
}

export interface Obstacle extends Rect {
  /** 이름표의 주인인 점이다. 제 이름표와는 가까워도 된다. */
  readonly pointOf?: string;
}

export interface Placed extends Rect {
  readonly key: string;
}

export interface Ground {
  readonly bounds: Rect;
  readonly obstacles: readonly Obstacle[];
  /** 덮어도 되지만 적게 덮고 싶은 점들이다. */
  readonly dots: readonly (readonly [number, number])[];
  readonly unit: number;
}

const STEPS = [0, 16, 30, 46, 64, 84, 106, 130, 158, 190] as const;
const PAD = 6;
/** 점의 바로 위나 아래에 가운데로 서려면 이만큼은 떨어져야 한다. */
const CENTERED_FROM = 30;
/** 대각선으로 더 비켜 보는 거리다. */
const ASIDE = { steps: [16, 34], from: 16, to: 64 };
const COST = { covers: 10_000, crosses: 400, dot: 8, wrongSide: 14, secondSide: 6, centered: -4 };
const MARGIN = { point: 13, box: 4 };

export function placeLabels(anchors: readonly Anchor[], ground: Ground): readonly Placed[] {
  const placed: Placed[] = [];
  for (const anchor of anchors) {
    const others = { ...ground, obstacles: [...ground.obstacles, ...placed] };
    const spot =
      bestSpot(anchor, others) ??
      // 제 쪽에 설 자리가 없으면 하한선의 반대쪽까지 찾는다.
      (anchor.within === undefined ? null : bestSpot({ ...anchor, within: undefined }, others)) ??
      forced(anchor, ground.bounds);
    placed.push({ key: anchor.key, ...spot });
  }
  return placed;
}

interface Candidate {
  readonly x: number;
  readonly y: number;
  /** 점에서 멀수록, 덜 좋은 쪽일수록 크다. 배율 1의 px이다. */
  readonly far: number;
}

function candidatesOf(anchor: Anchor, unit: number): readonly Candidate[] {
  const { x, y, width, height, radius, leftFirst = false } = anchor;
  const right = x + radius + PAD * unit;
  const left = x - radius - PAD * unit - width;
  const [rightCost, leftCost] = leftFirst ? [COST.secondSide, 0] : [0, COST.secondSide];
  return STEPS.flatMap((step) =>
    (step === 0 ? [1] : [-1, 1]).flatMap((side) => {
      const top = y + step * side * unit - height / 2;
      const aside = step >= ASIDE.from && step <= ASIDE.to ? ASIDE.steps : [];
      return [
        { x: right, y: top, far: step + rightCost },
        { x: left, y: top, far: step + leftCost },
        ...(step >= CENTERED_FROM ? [{ x: x - width / 2, y: top, far: step + COST.centered }] : []),
        ...aside.flatMap((shift) => [
          { x: left - shift * unit, y: top, far: step + shift + COST.secondSide },
          { x: right + shift * unit, y: top, far: step + shift + COST.secondSide }
        ])
      ];
    })
  );
}

function bestSpot(anchor: Anchor, ground: Ground): Rect | null {
  const { width, height } = anchor;
  let best: { readonly rect: Rect; readonly cost: number } | null = null;
  for (const { x, y, far } of candidatesOf(anchor, ground.unit)) {
    const rect = { x, y, width, height };
    if (!fits(rect, anchor, ground.bounds)) continue;
    const cost = far + costOf(rect, far, anchor, ground);
    if (best === null || cost < best.cost) best = { rect, cost };
  }
  return best?.rect ?? null;
}

function fits({ x, y, width, height }: Rect, { within }: Anchor, bounds: Rect): boolean {
  if (x < bounds.x || x + width > bounds.x + bounds.width) return false;
  if (y < bounds.y || y + height > bounds.y + bounds.height) return false;
  if (within === undefined) return true;
  return 'above' in within ? y + height <= within.above : y >= within.below;
}

function costOf(rect: Rect, far: number, anchor: Anchor, { obstacles, dots, unit }: Ground) {
  const middle = rect.y + rect.height / 2;
  let cost = 0;
  if (anchor.prefers === 'above' && middle > anchor.y + 2) cost += COST.wrongSide;
  if (anchor.prefers === 'below' && middle < anchor.y - 2) cost += COST.wrongSide;
  for (const other of obstacles) {
    const near = other.pointOf !== undefined && other.pointOf !== anchor.key;
    if (overlaps(rect, other, (near ? MARGIN.point : MARGIN.box) * unit)) cost += COST.covers;
    else if (far >= STEPS[1] && isCrossed(anchor, rect, other, unit)) cost += COST.crosses;
  }
  for (const [x, y] of dots)
    if (
      x > rect.x - 3 * unit &&
      x < rect.x + rect.width + 3 * unit &&
      y > rect.y &&
      y < rect.y + rect.height
    )
      cost += COST.dot;
  return cost;
}

const overlaps = (left: Rect, right: Rect, margin: number): boolean =>
  left.x < right.x + right.width + margin &&
  left.x + left.width > right.x - margin &&
  left.y < right.y + right.height + margin &&
  left.y + left.height > right.y - margin;

const CROSS_CHECKS = 12;

/** 점에서 이름표까지 잇는 선이 다른 주요 점이나 이름표를 지나는가다. */
function isCrossed(anchor: Anchor, rect: Rect, other: Obstacle, unit: number): boolean {
  if (other.pointOf === anchor.key) return false;
  const margin = (other.pointOf === undefined ? 2 : 1) * unit;
  const end = nearestEdge(anchor, rect);
  for (let step = 1; step <= CROSS_CHECKS; step++) {
    const x = between(anchor.x, end.x, step / CROSS_CHECKS);
    const y = between(anchor.y, end.y, step / CROSS_CHECKS);
    if (
      x > other.x - margin &&
      x < other.x + other.width + margin &&
      y > other.y - margin &&
      y < other.y + other.height + margin
    )
      return true;
  }
  return false;
}

/** 이름표에서 점에 가장 가까운 자리다. 잇는 선이 여기서 끝난다. */
export function nearestEdge(
  { x, y }: { readonly x: number; readonly y: number },
  rect: Rect
): { readonly x: number; readonly y: number } {
  return {
    x: clampTo(x, rect.x, rect.x + rect.width),
    y: clampTo(y, rect.y, rect.y + rect.height)
  };
}

/** 어디에도 설 수 없으면 점 곁에서 그림 안으로만 밀어 넣는다. */
function forced({ x, y, radius, width, height }: Anchor, bounds: Rect): Rect {
  return {
    x: clampTo(x + radius, bounds.x, Math.max(bounds.x, bounds.x + bounds.width - width)),
    y: clampTo(y - height / 2, bounds.y, Math.max(bounds.y, bounds.y + bounds.height - height)),
    width,
    height
  };
}
