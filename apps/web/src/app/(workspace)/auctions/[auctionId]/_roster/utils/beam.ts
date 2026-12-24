/**
 * @module 책임: 명단 전체를 한 줄에 세우는 점 띠의 자리 셈을 맡는다. 축은 하한율 둘레에 고정해 공고를 옮겨 다녀도 같은 자리가 같은 값이고, 축보다 높은 값은 수로 센다.
 */
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { swarm } from '@/app/(workspace)/auctions/[auctionId]/_utils/swarm';
import type { Spot } from './spots';

/** 하한율에서 아래위로 보이는 폭(%p)이다. */
const BELOW = 2.1;
const ABOVE = 2.05;
const FLOOR_TEXT = 104;
/** 띠에서 아래 글자의 밑줄까지다. 점이 높이 쌓이면 글자가 그만큼 내려간다. */
export const TEXT_DROP = 38;
const TEXT_DROP_MOST = 54;
const TEXT_RISE = 14;

export interface BeamDot {
  readonly spot: Spot;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface BeamView {
  readonly from: number;
  readonly to: number;
  readonly floorX: number | null;
  /** 하한과 눈금 글자의 밑줄이다. */
  readonly textY: number;
  readonly ticks: readonly { readonly value: number; readonly x: number }[];
  readonly dots: readonly BeamDot[];
  readonly beyond: number;
}

export function beamDomain(floorRate: number, floor: Rate | null): readonly [number, number] {
  const low = floorRate - BELOW;
  return [floor === null ? low : Math.min(low, floor.at - 0.12), floorRate + ABOVE];
}

export function beamView(input: {
  readonly from: number;
  readonly to: number;
  readonly y: number;
  readonly radius: number;
  readonly floorRate: number;
  readonly floor: Rate | null;
  readonly spots: readonly Spot[];
}): BeamView {
  const { from, to, y, radius, floorRate, floor } = input;
  const [low, high] = beamDomain(floorRate, floor);
  const xOf = (value: number) => from + ((value - low) / (high - low)) * (to - from);
  const listed = input.spots.filter((spot) => spot.kind !== 'eatbid');
  const inside = listed
    .filter((spot) => spot.rate.at >= low && spot.rate.at <= high)
    .toSorted((left, right) => left.rate.at - right.rate.at);
  const places = swarm(
    inside.map((spot) => xOf(spot.rate.at)),
    radius
  );
  const floorX = floor === null ? null : xOf(floor.at);
  const narrow = to - from < 420;
  const stacked = Math.max(0, ...places.map(({ across }) => across)) + radius;
  return {
    from,
    to,
    floorX,
    textY: y + Math.min(TEXT_DROP_MOST, Math.max(TEXT_DROP, stacked + TEXT_RISE)),
    ticks: [floorRate, floorRate + 1, floorRate + 2]
      .filter((value, index) => !(narrow && index === 1))
      .map((value) => ({ value, x: xOf(value) }))
      .filter(({ x }) => floorX === null || x - floorX > FLOOR_TEXT),
    // 색이 있는 점이 위에 서도록 나중에 그린다.
    dots: inside
      .map((spot, index) => ({
        spot,
        x: places[index]?.along ?? 0,
        y: y + (places[index]?.across ?? 0),
        radius: spot.kind === 'other' ? radius : radius + 1.5
      }))
      .toSorted(
        (left, right) => Number(right.spot.kind === 'other') - Number(left.spot.kind === 'other')
      ),
    beyond: listed.filter((spot) => spot.rate.at > high).length
  };
}
