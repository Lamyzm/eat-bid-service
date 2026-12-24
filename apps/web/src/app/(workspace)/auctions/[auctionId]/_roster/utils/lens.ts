/**
 * @module 책임: 돋보기의 자리 셈을 맡는다 — 둥근 유리 안에 드는 값의 가로 자리, 눈금, 하한미달 자리, 이름표가 서로 겹치지 않는 자리. 이름표는 차례가 앞선 점부터 자리를
 * 갖고, 들어갈 자리가 없으면 그리지 않는다.
 */
import { nameWidth } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { faceTags } from './lens-face-tags';
import { SPOT_ORDER, type Spot } from './spots';

export interface LensPlace {
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
}

/** 큰 유리에서는 안의 점과 글자를 유리와 같은 비율로 키운다. 자리는 키우기 전 크기로 셈하고 그릴 때 `grow`만큼 늘린다. */
export function grownLens(place: LensPlace, plain: number, most: number) {
  const grow = Math.max(1, Math.min(most, place.radius / plain));
  return {
    grow,
    place: { cx: place.cx / grow, cy: place.cy / grow, radius: place.radius / grow }
  };
}

export interface LensWindow {
  readonly center: number;
  /** 유리 지름이 보여 주는 폭(%p)이다. */
  readonly span: number;
}

export interface LensDot {
  readonly spot: Spot;
  readonly x: number;
  readonly radius: number;
}

export interface LensTag {
  readonly spot: Spot;
  readonly x: number;
  readonly y: number;
  /** 이름표가 점에서 두 줄 이상 떨어지면 점과 잇는다. */
  readonly lead: string | null;
}

export interface LensView {
  readonly ticks: readonly {
    readonly x: number;
    readonly value: number;
    readonly named: boolean;
  }[];
  /** 하한의 가로 자리다. 유리 안에 하한이 없고 모두 하한 이상이면 null이다. */
  readonly floorX: number | null;
  /** `하한미달` 글이 유리 안에 다 들고 이름표와 겹치지 않는가다. */
  readonly floorNamed: boolean;
  readonly dots: readonly LensDot[];
  readonly tags: readonly LensTag[];
}

const LINE = 44;
/** 눈금 글(`88.65`) 둘이 나란히 설 수 있는 간격이다. */
const TICK_TEXT = 44;
/** `하한미달` 글의 폭, 하한에서 떨어진 거리, 줄에서 올라간 높이다. */
const FLOOR_WORD = { width: 50, gap: 8, rise: 22 } as const;
/** 유리 아래쪽 눈금 글의 높이다. */
export function tickTextY({ cy, radius }: LensPlace): number {
  return cy + radius * 0.86;
}
const DOT_RADIUS = { won: 11, mine: 11, eatbid: 11, own: 9, other: 8 } as const;

function tagHalf(name: string): number {
  return Math.max(nameWidth(name), 58) / 2 + 7;
}

function tickStep(span: number): number {
  if (span <= 0.1) return 0.02;
  return span <= 0.3 ? 0.05 : 0.2;
}

/** 펼친 칸의 이름표가 차례로 찾아보는 줄이다. 음수가 줄 위다. */
const LEVELS = [-1, 1, -2, 2, -3, 3] as const;

export function lensX({ cx, radius }: LensPlace, { center, span }: LensWindow, value: number) {
  return cx + ((value - center) / span) * 2 * radius * 0.92;
}

export function lensView(input: {
  readonly place: LensPlace;
  readonly window: LensWindow;
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  /** 펼친 칸이다. 눈금 글과 여러 줄 이름표가 선다. */
  readonly roomy: boolean;
}): LensView {
  const { place, window, spots, floor, roomy } = input;
  const { cx, cy, radius } = place;
  const xOf = (value: number) => lensX(place, window, value);
  const reach = (dy: number) => Math.sqrt(Math.max(0, radius * radius - dy * dy));

  const step = tickStep(window.span);
  const gap = xOf(step) - xOf(0);
  const first = Math.ceil((window.center - window.span / 2) / step);
  const last = Math.floor((window.center + window.span / 2) / step);
  const ticks = Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => {
    const value = (first + index) * step;
    const x = xOf(value);
    return { x, value, named: roomy && gap >= TICK_TEXT && Math.abs(x - cx) < radius * 0.42 };
  }).filter(({ x }) => reach(x - cx) > radius * 0.45);

  const distance = (spot: Spot) => Math.abs(spot.rate.at - window.center);
  const shown = spots
    .filter((spot) => Math.abs(xOf(spot.rate.at) - cx) < radius * 0.94)
    .toSorted(
      (left, right) =>
        SPOT_ORDER[left.kind] - SPOT_ORDER[right.kind] || distance(left) - distance(right)
    );
  const taken = new Map<number, (readonly [number, number])[]>();
  /** 이음선이다. 곧게 그으면 가까운 줄의 이름표를 지날 때 그 이름표의 가까운 끝으로 돌아간다. */
  const leadTo = (level: number, dotX: number, x: number, y: number) => {
    const side = Math.sign(level);
    const end = `${x} ${side < 0 ? y + 22 : y - 16}`;
    const near = taken.get(side) ?? [];
    const rowEnd = LINE + 10;
    const far = dotX + ((x - dotX) * rowEnd) / Math.abs((side < 0 ? y + 22 : y - 16) - cy);
    const block = near.find(([from, to]) => Math.max(dotX, far) > from && Math.min(dotX, far) < to);
    if (block === undefined) return `M${dotX} ${cy}L${end}`;
    const [from, to] = block;
    const inside = reach(rowEnd);
    const left = dotX - from < to - dotX;
    const turn = (left && from > cx - inside) || to > cx + inside ? from : to;
    taken.set(side, [...near, [turn - 3, turn + 3]]);
    return `M${dotX} ${cy}L${turn} ${cy + side * 14}V${cy + side * rowEnd}L${end}`;
  };
  const stackedTag = (spot: Spot): LensTag[] => {
    const half = tagHalf(spot.name);
    const dotX = xOf(spot.rate.at);
    for (const level of LEVELS) {
      const y = level < 0 ? cy - 34 + (level + 1) * LINE : cy + 34 + (level - 1) * LINE;
      const room = reach(Math.max(Math.abs(y - 20 - cy), Math.abs(y + 18 - cy)));
      if (room < half) continue;
      const x = Math.max(cx - room + half, Math.min(cx + room - half, dotX));
      if (Math.abs(x - dotX) > half + (spot.kind === 'other' ? 20 : 50)) continue;
      const row = taken.get(level) ?? [];
      if (row.some(([from, to]) => x - half < to && x + half > from)) continue;
      taken.set(level, [...row, [x - half, x + half]]);
      return [{ spot, x, y, lead: Math.abs(level) > 1 ? leadTo(level, dotX, x, y) : null }];
    }
    return [];
  };
  const tags = roomy ? shown.flatMap(stackedTag) : faceTags({ place, spots: shown, xOf });

  const floorX = floor === null ? null : xOf(floor.at);
  const wordEnd = (floorX ?? 0) - FLOOR_WORD.gap;
  const wordStart = wordEnd - FLOOR_WORD.width;
  const floorNamed =
    floorX !== null &&
    wordStart > cx - reach(FLOOR_WORD.rise) &&
    !tags.some(({ spot, x, y }) => {
      const half = tagHalf(spot.name);
      return y < cy && y > cy - LINE && x - half < wordEnd && x + half > wordStart;
    });
  // 작은 유리에서는 아래 이름표가 눈금 글 자리까지 내려온다. 이름표가 먼저다.
  const covered = tags.some(({ y }) => y + 18 > tickTextY(place) - 18);
  return {
    ticks: covered ? ticks.map((tick) => ({ ...tick, named: false })) : ticks,
    floorX: floorX === null || floorX < cx - radius ? null : Math.min(floorX, cx + radius),
    floorNamed,
    // 차례가 앞선 점이 맨 위에 서도록 나중에 그린다.
    dots: shown
      .toReversed()
      .map((spot) => ({ spot, x: xOf(spot.rate.at), radius: DOT_RADIUS[spot.kind] })),
    tags
  };
}

/** 유리 지름에 견줘 점들이 차지하는 폭이다. 이름표가 가장자리에서 잘리지 않게 남긴다. */
const FILL = 1.7;
const CLOSEST = 0.062;
/** 내 값이 낙찰에서 이보다 멀면 확대할 까닭이 없어 넓게 본다. */
const FAR = 0.05;

function around(values: readonly number[], least: number): LensWindow {
  const low = Math.min(...values);
  const high = Math.max(...values);
  return { center: (low + high) / 2, span: Math.max(least, (high - low) * FILL) };
}

/** 접힌 칸의 돋보기가 처음 보는 곳이다. 낙찰과 견줄 값이 함께 들어온다. eatbid 값이 멀면 낙찰과 내 값만 본다. */
export function faceWindow(spots: readonly Spot[]): LensWindow {
  const at = (kind: Spot['kind']) => spots.find((spot) => spot.kind === kind)?.rate.at;
  const mine = at('mine');
  const eatbid = at('eatbid');
  const won = at('won') ?? mine ?? eatbid ?? spots[0]?.rate.at ?? 90;
  if (mine === undefined) return around(eatbid === undefined ? [won] : [won, eatbid], 0.12);
  if (Math.abs(mine - won) > FAR) return around([won, mine], 1);
  const close = eatbid !== undefined && Math.abs(eatbid - won) <= FAR;
  return around(close ? [won, mine, eatbid] : [won, mine], CLOSEST);
}
