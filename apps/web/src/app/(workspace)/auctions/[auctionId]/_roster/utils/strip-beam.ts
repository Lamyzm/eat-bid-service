/**
 * @module 책임: 접힌 명단 그림의 자리 셈을 맡는다. 위 띠에는 명단 전체가 서고, 아래 띠는 하한과 낙찰값과 내 값이 모인 구간만 늘려 이름표를 붙인다. 넣지 않은 사업장은 내 값
 * 자리에 받은 추천이 서고, 명단에 없는 값이라 아래 띠에만 둔다. 자릿수를 빠뜨린 투찰처럼 멀리 떨어진 값은 띠의 끝에 세워, 그 하나 때문에 나머지가 한 점으로 뭉치지 않게 한다.
 */
import { nameWidth } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import { rateDigits, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { winningRoomOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/winning-room';
import { beamDomain } from './beam';
import type { Spot, SpotKind } from './spots';

/** 위 띠의 높이 가운데와 양 끝의 여백이다. */
const TOP = 9;
const SIDE = 6;
/** 값의 끝에 두는 여백(%p)이다. */
const EDGE = 0.08;
/** 고른 구간이 위아래로 차지하는 반높이다. */
const WINDOW = 7;
const LENS = 13;
const LEAST_PAD = 0.05;
const PAD_SHARE = 0.16;
/** 띠에서 이름표의 밑줄까지와, 겹친 이름표가 한 단 더 물러나는 폭이다. */
const TAG_RISE = 20;
const TAG_DROP = 30;
const TAG_STEP = 17;
const TAG_GAP = 8;

export interface StripDot {
  readonly key: string;
  readonly kind: SpotKind;
  readonly x: number;
  readonly radius: number;
}

export interface StripTag {
  readonly key: 'floor' | 'won' | 'mine' | 'offer';
  readonly text: string;
  readonly x: number;
  readonly y: number;
}

export interface StripLens {
  readonly y: number;
  readonly half: number;
  /** 위 띠에서 늘려 보인 구간이다. */
  readonly window: { readonly x: number; readonly width: number; readonly half: number };
  readonly floorX: number | null;
  /** 하한부터 낙찰값까지다. 이 안에 넣었으면 낙찰이다. */
  readonly winning: { readonly x: number; readonly width: number } | null;
  readonly dots: readonly StripDot[];
  /** 받은 추천의 자리다. 하한보다 낮으면 빈 마름모로 그린다. */
  readonly offer: { readonly x: number; readonly low: boolean } | null;
  readonly tags: readonly StripTag[];
}

export interface StripBeamView {
  readonly y: number;
  readonly dots: readonly StripDot[];
  /** 늘려 볼 하한도 낙찰값도 내 값도 추천도 모르면 null이다. */
  readonly lens: StripLens | null;
}

/** 색이 있는 점이 위에 서도록 나중에 그린다. */
const DRAW_ORDER = { other: 0, own: 1, eatbid: 1, won: 2, mine: 3 } as const satisfies Record<
  SpotKind,
  number
>;

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

export function stripBeam(input: {
  readonly width: number;
  readonly height: number;
  readonly spots: readonly Spot[];
  readonly floor: Rate | null;
  readonly floorRate: number;
  /** 고른 사업장이 넣지 않은 이 공고에서 마감 전에 받은 추천이다. */
  readonly offer: Rate | null;
}): StripBeamView {
  const { width, height, floor, floorRate, offer } = input;
  const spots = input.spots.toSorted(
    (left, right) => DRAW_ORDER[left.kind] - DRAW_ORDER[right.kind]
  );
  const [low, high] = domainOf(spots, floor, floorRate);
  const xOf = (at: number) =>
    SIDE + ((clamp(at, low, high) - low) / (high - low)) * (width - 2 * SIDE);
  const dots = spots.map(
    ({ key, kind, rate }): StripDot => ({
      key,
      kind,
      x: xOf(rate.at),
      radius: kind === 'other' ? 2.4 : 3.2
    })
  );
  const won = spots.find(({ kind }) => kind === 'won') ?? null;
  const mine = spots.find(({ kind }) => kind === 'mine') ?? null;
  const marks = [
    ...[floor, won?.rate ?? null, mine?.rate ?? null].flatMap((rate) =>
      rate === null || rate.at < low || rate.at > high ? [] : [rate.at]
    ),
    ...(offer === null ? [] : [offer.at])
  ];
  if (marks.length === 0) return { y: TOP, dots, lens: null };

  const least = Math.min(...marks);
  const most = Math.max(...marks);
  const pad = Math.max(LEAST_PAD, (most - least) * PAD_SHARE);
  const [from, to] = [least - pad, most + pad];
  const lensX = (at: number) => ((at - from) / (to - from)) * width;
  const y = Math.round(height * 0.63);
  const isInside = (at: number) => at >= from && at <= to;
  const room = winningRoomOf(floor, won?.rate ?? null);
  const floorX = floor === null || !isInside(floor.at) ? null : lensX(floor.at);
  return {
    y: TOP,
    dots,
    lens: {
      y,
      half: LENS,
      window: { x: xOf(from), width: Math.max(2, xOf(to) - xOf(from)), half: WINDOW },
      floorX,
      winning:
        room === null || floorX === null
          ? null
          : { x: floorX, width: Math.max(2, lensX(room.won.at) - floorX) },
      dots: spots
        .filter(({ rate }) => isInside(rate.at))
        .map(({ key, kind, rate }) => ({
          key,
          kind,
          x: lensX(rate.at),
          radius: kind === 'won' || kind === 'mine' ? 7 : 5
        })),
      offer:
        offer === null ? null : { x: lensX(offer.at), low: floor !== null && offer.at < floor.at },
      tags: tagsOf({ width, y, lensX, isInside, floor, won, mine, offer })
    }
  };
}

/** 명단의 값이 모두 드는 폭이다. 하한율에서 멀리 벗어난 값은 폭을 넓히지 못한다. */
function domainOf(
  spots: readonly Spot[],
  floor: Rate | null,
  floorRate: number
): readonly [number, number] {
  const [least, most] = beamDomain(floorRate, floor);
  const inside = [
    ...spots.map(({ rate }) => rate.at),
    ...(floor === null ? [] : [floor.at])
  ].filter((at) => at >= least && at <= most);
  return inside.length === 0
    ? [least, most]
    : [Math.min(...inside) - EDGE, Math.max(...inside) + EDGE];
}

/** 하한은 띠 아래, 낙찰은 위에 선다. 내 값은 아래에 서고, 추천은 아래가 차 있으면 위로 간다. 설 자리가 다 찼으면 아래에서 한 단 더 내려간다. */
function tagsOf(input: {
  readonly width: number;
  readonly y: number;
  readonly lensX: (at: number) => number;
  readonly isInside: (at: number) => boolean;
  readonly floor: Rate | null;
  readonly won: Spot | null;
  readonly mine: Spot | null;
  readonly offer: Rate | null;
}): readonly StripTag[] {
  const { width, y, lensX, isInside, floor, won, mine, offer } = input;
  const [above, below, lower] = [y - TAG_RISE, y + TAG_DROP, y + TAG_DROP + TAG_STEP];
  const placed: (StripTag & { readonly half: number })[] = [];
  const put = (key: StripTag['key'], name: string, rate: Rate | null, lines: readonly number[]) => {
    if (rate === null || !isInside(rate.at)) return;
    const text = `${name} ${rateDigits(rate)}`;
    const half = nameWidth(text) / 2;
    const x = clamp(lensX(rate.at), half, Math.max(half, width - half));
    const isFree = (line: number) =>
      placed.every((tag) => tag.y !== line || Math.abs(tag.x - x) >= tag.half + half + TAG_GAP);
    placed.push({ key, text, x, half, y: lines.find(isFree) ?? lower });
  };
  put('floor', '하한', floor, [below]);
  put('won', won?.name ?? '', won?.rate ?? null, [above]);
  put('mine', mine?.name ?? '', mine?.rate ?? null, [below]);
  put('offer', '추천', offer, [below, above]);
  return placed.map(({ key, text, x, y: line }) => ({ key, text, x, y: line }));
}
