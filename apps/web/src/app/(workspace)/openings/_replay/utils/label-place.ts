/**
 * @module 책임: 그림 안의 이름표가 설 자리를 찾는다. 점에서 가까우면서 다른 이름표와 주요 점을 덮지 않고, 회색 점을 적게 덮고, 하한선의 제 쪽에 남는 곳을 고른다.
 * 제 쪽에서는 무엇을 덮을 수밖에 없으면 하한선의 반대쪽에 세운다. 무엇이라고 적는지는 모른다.
 */
import type { Rect } from '@/app/(workspace)/openings/_utils/brush';
import { between, clampTo } from '@/app/(workspace)/openings/_utils/easing';

interface Point {
  readonly x: number;
  readonly y: number;
}

/** 이름표가 가리키는 점이다. 이름표는 반지름만큼 떨어져 선다. */
export interface Pointed extends Point {
  readonly radius: number;
}

export interface Anchor extends Pointed {
  readonly key: string;
  readonly width: number;
  readonly height: number;
  /** 되도록 점의 위나 아래에 선다. */
  readonly prefers?: 'above' | 'below';
  /** 점이 그림의 오른쪽 끝에 있어 왼쪽에 서는 편이 낫다. */
  readonly leftFirst?: boolean;
  /** 되도록 이 높이 위에, 또는 아래에 선다. 하한선의 제 쪽이다. */
  readonly within?: { readonly above: number } | { readonly below: number };
}

export interface Obstacle extends Rect {
  /** 이름표의 주인인 점이다. 제 이름표와는 가까워도 된다. */
  readonly pointOf?: string;
  /** 글이 아니라 선이다. 잇는 선이 지나가도 글을 읽을 수 있다. */
  readonly isLine?: true;
  /** 먼저 선 이름표가 가리키는 점이다. 둘을 잇는 선 위에도 서지 않는다. */
  readonly from?: Pointed;
}

export interface Spot {
  readonly rect: Rect;
  /** 다른 이름표나 주요 점을 덮는 자리밖에 없었다. */
  readonly covers: boolean;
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
const COST = {
  covers: 10_000,
  crossesText: 1_500,
  beyondFloor: 600,
  crosses: 400,
  dot: 24,
  wrongSide: 14,
  secondSide: 6,
  centered: -4
};
const MARGIN = { point: 13, box: 4 };

export function spotFor(anchor: Anchor, ground: Ground): Spot {
  const { width, height } = anchor;
  let best: { readonly rect: Rect; readonly cost: number } | null = null;
  for (const { x, y, far } of candidatesOf(anchor, ground.unit)) {
    const rect = { x, y, width, height };
    if (!fits(rect, ground.bounds)) continue;
    const cost = far + costOf(rect, anchor, ground);
    if (best === null || cost < best.cost) best = { rect, cost };
  }
  if (best === null) return { rect: forced(anchor, ground.bounds), covers: true };
  return { rect: best.rect, covers: best.cost >= COST.covers };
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

const fits = ({ x, y, width, height }: Rect, bounds: Rect): boolean =>
  x >= bounds.x &&
  x + width <= bounds.x + bounds.width &&
  y >= bounds.y &&
  y + height <= bounds.y + bounds.height;

/** 하한선의 제 쪽을 벗어났다. */
function isBeyond({ y, height }: Rect, { within }: Anchor): boolean {
  if (within === undefined) return false;
  return 'above' in within ? y + height > within.above : y < within.below;
}

function costOf(rect: Rect, anchor: Anchor, { obstacles, dots, unit }: Ground) {
  const middle = rect.y + rect.height / 2;
  const lead = leadOf(rect, anchor, unit);
  let cost = isBeyond(rect, anchor) ? COST.beyondFloor : 0;
  if (anchor.prefers === 'above' && middle > anchor.y + 2) cost += COST.wrongSide;
  if (anchor.prefers === 'below' && middle < anchor.y - 2) cost += COST.wrongSide;
  for (const other of obstacles) {
    const near = other.pointOf !== undefined && other.pointOf !== anchor.key;
    if (overlaps(rect, other, (near ? MARGIN.point : MARGIN.box) * unit)) cost += COST.covers;
    else if (other.pointOf !== anchor.key && isOn(lead, other, near ? 1 : 2, unit))
      cost += near || other.isLine === true ? COST.crosses : COST.crossesText;
    if (other.from !== undefined && isOn(leadOf(other, other.from, unit), rect, 2, unit))
      cost += COST.crossesText;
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

interface Lead {
  readonly start: Point;
  readonly end: Point;
}

/** 선은 점과 이름표에서 조금 떨어져 시작하고 끝난다. 이보다 짧으면 긋지 않는다. */
const LEAD = { least: 9, gap: 3 };

/** 점에서 떨어져 선 이름표를 점과 잇는 선이다. 바로 곁에 있으면 없다. */
export function leadOf(label: Rect, from: Pointed, unit: number): Lead | null {
  const gap = LEAD.gap * unit;
  const edge = {
    x: clampTo(from.x, label.x, label.x + label.width),
    y: clampTo(from.y, label.y + gap, label.y + label.height - gap)
  };
  const far = Math.hypot(edge.x - from.x, edge.y - from.y);
  if (far <= from.radius + LEAD.least * unit) return null;
  const across = (edge.x - from.x) / far;
  const down = (edge.y - from.y) / far;
  return {
    start: { x: from.x + across * from.radius, y: from.y + down * from.radius },
    end: { x: edge.x - across * gap, y: edge.y - down * gap }
  };
}

/** 잇는 선이 이 자리를 지난다. */
function isOn(lead: Lead | null, box: Rect, margin: number, unit: number): boolean {
  if (lead === null) return false;
  const { start, end } = lead;
  const around = margin * unit;
  return Array.from({ length: CROSS_CHECKS + 1 }, (_, step) => step / CROSS_CHECKS).some((at) => {
    const x = between(start.x, end.x, at);
    const y = between(start.y, end.y, at);
    return (
      x > box.x - around &&
      x < box.x + box.width + around &&
      y > box.y - around &&
      y < box.y + box.height + around
    );
  });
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
