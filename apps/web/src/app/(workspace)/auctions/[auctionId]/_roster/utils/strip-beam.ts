/**
 * @module 책임: 접힌 명단 그림의 자리 셈을 맡는다. 위 띠에는 명단 전체가 서고, 아래 띠는 하한과 낙찰값과 내 값이 모인 구간만 늘려 이름표를 붙인다. 자릿수를 빠뜨린
 * 투찰처럼 멀리 떨어진 값은 띠의 끝에 세워, 그 하나 때문에 나머지가 한 점으로 뭉치지 않게 한다.
 */
import { nameWidth } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import { rateDigits, type Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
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
  readonly key: 'floor' | 'won' | 'mine';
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
  readonly tags: readonly StripTag[];
}

export interface StripBeamView {
  readonly y: number;
  readonly dots: readonly StripDot[];
  /** 늘려 볼 하한도 낙찰값도 내 값도 모르면 null이다. */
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
}): StripBeamView {
  const { width, height, floor, floorRate } = input;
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
  const marks = [floor, won?.rate ?? null, mine?.rate ?? null].flatMap((rate) =>
    rate === null || rate.at < low || rate.at > high ? [] : [rate.at]
  );
  if (marks.length === 0) return { y: TOP, dots, lens: null };

  const least = Math.min(...marks);
  const most = Math.max(...marks);
  const pad = Math.max(LEAST_PAD, (most - least) * PAD_SHARE);
  const [from, to] = [least - pad, most + pad];
  const lensX = (at: number) => ((at - from) / (to - from)) * width;
  const y = Math.round(height * 0.63);
  const isInside = (at: number) => at >= from && at <= to;
  const winX = won === null || floor === null ? null : lensX(won.rate.at);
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
        winX === null || floorX === null || winX < floorX
          ? null
          : { x: floorX, width: Math.max(2, winX - floorX) },
      dots: spots
        .filter(({ rate }) => isInside(rate.at))
        .map(({ key, kind, rate }) => ({
          key,
          kind,
          x: lensX(rate.at),
          radius: kind === 'won' || kind === 'mine' ? 7 : 5
        })),
      tags: tagsOf({ width, y, lensX, isInside, floor, won, mine })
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

/** 하한과 내 값은 띠 아래, 낙찰은 위에 선다. 아래의 둘이 겹치면 뒤의 것이 한 단 내려간다. */
function tagsOf(input: {
  readonly width: number;
  readonly y: number;
  readonly lensX: (at: number) => number;
  readonly isInside: (at: number) => boolean;
  readonly floor: Rate | null;
  readonly won: Spot | null;
  readonly mine: Spot | null;
}): readonly StripTag[] {
  const { width, y, lensX, isInside, floor, won, mine } = input;
  const place = (text: string, at: number) => {
    const half = nameWidth(text) / 2;
    return { half, x: clamp(lensX(at), half, Math.max(half, width - half)) };
  };
  const floorTag = floor === null || !isInside(floor.at) ? null : `하한 ${rateDigits(floor)}`;
  const mineTag =
    mine === null || !isInside(mine.rate.at) ? null : `${mine.name} ${rateDigits(mine.rate)}`;
  const below =
    floor === null || floorTag === null ? null : { text: floorTag, ...place(floorTag, floor.at) };
  const own =
    mine === null || mineTag === null ? null : { text: mineTag, ...place(mineTag, mine.rate.at) };
  const isOver =
    below !== null && own !== null && Math.abs(below.x - own.x) < below.half + own.half + TAG_GAP;
  const wonTag =
    won === null || !isInside(won.rate.at) ? null : `${won.name} ${rateDigits(won.rate)}`;
  return [
    ...(below === null
      ? []
      : [{ key: 'floor' as const, text: below.text, x: below.x, y: y + TAG_DROP }]),
    ...(won === null || wonTag === null
      ? []
      : [{ key: 'won' as const, text: wonTag, x: place(wonTag, won.rate.at).x, y: y - TAG_RISE }]),
    ...(own === null
      ? []
      : [
          {
            key: 'mine' as const,
            text: own.text,
            x: own.x,
            y: y + TAG_DROP + (isOver ? TAG_STEP : 0)
          }
        ])
  ];
}
