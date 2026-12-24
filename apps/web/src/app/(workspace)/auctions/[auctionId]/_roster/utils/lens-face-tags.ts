/**
 * @module 책임: 접힌 칸의 작은 돋보기에서 이름표가 설 자리를 정한다. 낙찰은 줄 위, 내 값은 줄 아래에 서고, eatbid 값은 둘 가운데 덜 밀리는 쪽에 나란히 선다. 점의
 * 좌우 차례를 지키며, 자리가 모자라면 eatbid가 아니라 옆 이름을 줄인다.
 */
import { clipName, nameWidth } from '@/app/(workspace)/auctions/[auctionId]/_utils/label-width';
import type { LensPlace, LensTag } from './lens';
import type { Spot } from './spots';

/** 이름표의 기준선이 줄에서 떨어진 거리와, 이름표의 먼 끝까지의 거리다. */
const OFF = 34;
const FAR_EDGE = 54;
/** 줄 아래 이름표는 이름이 값보다 줄에 가까워, 유리가 더 넓은 여기까지를 쓴다. */
const NAME_EDGE = 40;
/** 이름표가 점에서 이만큼 밀리면 점과 잇는다. */
const APART = 26;
const PAD = 5;
/** 값(`88.606%`) 한 줄의 폭이다. 이름은 이보다 좁게 줄이지 않는다. */
const VALUE = 58;

type Side = -1 | 1;

interface Seat {
  readonly spot: Spot;
  readonly dotX: number;
  readonly half: number;
  readonly x: number;
}

export function halfOf(name: string): number {
  return Math.max(nameWidth(name), VALUE) / 2 + PAD;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

/** 한 줄에 서는 자리다. 둘이면 겹친 만큼 양옆으로 나눠 민다. 다 담지 못하면 null이다. */
function seatsOf(
  spots: readonly { readonly spot: Spot; readonly dotX: number }[],
  cx: number,
  room: number,
  slack = 0
): readonly Seat[] | null {
  const kept = spots.find(({ spot }) => spot.kind === 'eatbid');
  const keptWidth = kept === undefined ? 0 : 2 * halfOf(kept.spot.name);
  const others = spots.length - (kept === undefined ? 0 : 1);
  const share = others === 0 ? 0 : (2 * room - keptWidth) / others;
  // 하나만 서면 이름은 값보다 넓은 줄의 폭까지 쓴다.
  const extra = spots.length === 1 ? slack : 0;
  if (keptWidth > 2 * room || (others > 0 && share < VALUE + 2 * PAD)) return null;
  const seats = spots
    .map(({ spot, dotX }) => {
      const name =
        spot.kind === 'eatbid' ? spot.name : clipName(spot.name, share + 2 * extra - 2 * PAD);
      const half = halfOf(name);
      const edge = room - Math.max(VALUE / 2 + PAD, half - extra);
      const x = clamp(dotX, cx - edge, cx + edge);
      return { spot: { ...spot, name }, dotX, half, x };
    })
    .toSorted((left, right) => left.dotX - right.dotX);
  const [left, right] = seats;
  if (left === undefined || right === undefined) return seats;
  const overlap = Math.max(0, left.half + right.half - (right.x - left.x));
  const leftX = clamp(
    left.x - overlap / 2,
    cx - room + left.half,
    cx + room - left.half - 2 * right.half
  );
  return [
    { ...left, x: leftX },
    { ...right, x: Math.max(right.x, leftX + left.half + right.half) }
  ];
}

function pushed(seats: readonly Seat[] | null): number {
  return seats === null
    ? Number.POSITIVE_INFINITY
    : Math.max(0, ...seats.map(({ x, dotX }) => Math.abs(x - dotX)));
}

export function faceTags(input: {
  readonly place: LensPlace;
  readonly spots: readonly Spot[];
  readonly xOf: (value: number) => number;
}): readonly LensTag[] {
  const { place, spots, xOf } = input;
  const { cx, cy, radius } = place;
  const reach = (dy: number) => Math.sqrt(Math.max(0, radius * radius - dy * dy));
  const room = reach(FAR_EDGE);
  const slack = reach(NAME_EDGE) - room;
  const find = (kind: Spot['kind']) =>
    spots
      .filter((spot) => spot.kind === kind)
      .slice(0, 1)
      .map((spot) => ({ spot, dotX: xOf(spot.rate.at) }));
  const above = find('won');
  const below = find('mine');
  const eatbid = find('eatbid');
  const alone = { above: seatsOf(above, cx, room), below: seatsOf(below, cx, room, slack) };
  const joined = {
    above: seatsOf([...above, ...eatbid], cx, room),
    below: seatsOf([...below, ...eatbid], cx, room)
  };
  const under = pushed(joined.below) <= pushed(joined.above);
  const rows: readonly (readonly [Side, readonly Seat[] | null])[] = [
    [-1, under ? alone.above : (joined.above ?? alone.above)],
    [1, under ? (joined.below ?? alone.below) : alone.below]
  ];
  return rows.flatMap(([side, seats]) =>
    (seats ?? []).map(({ spot, x, dotX }) => ({
      spot,
      x,
      y: cy + side * OFF,
      lead: Math.abs(x - dotX) > APART ? `M${dotX} ${cy}L${x} ${cy + side * 17}` : null
    }))
  );
}
