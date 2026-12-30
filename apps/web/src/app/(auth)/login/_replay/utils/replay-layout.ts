/**
 * @module 책임: 네모 293개가 세 장면에서 설 자리(시계 둘레 · 하한선 앞의 투찰 줄 · 전국 지도)와, 장면 사이에서 어느 네모가
 * 어디로 가는지의 짝을 한 번 계산해 둔다. 모두 200×200 그림 좌표다.
 */
import { ELEVEN_O_CLOCK, KOREA_DOTS, OPENINGS_BY_HALF_HOUR } from './replay-data';

export type Tone = 'ray' | 'ray-mid' | 'ray-top' | 'map' | 'map-near' | 'bid' | 'below' | 'won';

/** 시계와 투찰 줄에서는 네모가 이 수만큼의 묶음으로 겹쳐 있다가 전국 장면에서 하나씩 흩어진다. */
export const GROUPS = 24;
export const TURN = Math.PI * 2;
export const FLOOR_Y = 138;
/** 시계판 반지름과 바늘 둘(시침, 분침), 가운데 못의 크기다. 첫 그림(SVG)과 canvas가 함께 쓴다. */
export const FACE_RADIUS = 38;
export const HOUR_HAND = { length: 25, width: 5 } as const;
export const MINUTE_HAND = { length: 34, width: 3 } as const;
export const PIN_RADIUS = 3.6;
/** 낮은 값부터 줄 선 투찰에서 낙찰 자리다. 하한을 넘는 값 가운데 가장 낮다. */
export const WINNER = 7;
export const WINNER_SIZE = 24;
export const BID_SIZE = 5.6;
export const DOT_SIZE = 4.5;
export const RAY_WIDTH = 8.8;
export const RAY_START = 44;

export type Point = readonly [x: number, y: number];
interface TonedPoint {
  readonly x: number;
  readonly y: number;
  readonly tone: Tone;
}

export function onDial(radius: number, angle: number): Point {
  return [100 + radius * Math.sin(angle), 100 - radius * Math.cos(angle)];
}

const busiest = Math.max(...OPENINGS_BY_HALF_HOUR);
export const RAY_LENGTHS = OPENINGS_BY_HALF_HOUR.map((count) => 5 + (45 * count) / busiest);
export const RAY_TONES = OPENINGS_BY_HALF_HOUR.map((count, index): Tone => {
  if (index === ELEVEN_O_CLOCK) return 'ray-top';
  return count / busiest > 0.2 ? 'ray-mid' : 'ray';
});

/** 보기 좋게 흩어진 투찰 줄이다. 씨앗이 정해져 있어 서버와 브라우저, 다시 볼 때가 모두 같다. */
function bidRowHeights(): readonly number[] {
  let seed = 7431;
  const next = () => (seed = (seed * 16_807) % 2_147_483_647) / 2_147_483_647;
  next();
  const heights = Array.from({ length: GROUPS }, () => 0);
  let y = 145;
  for (let index = 0; index < WINNER; index++) {
    y += 0.9 + next() * 3.2;
    heights[WINNER - 1 - index] = y;
  }
  y = 129;
  for (let index = WINNER + 1; index < GROUPS; index++) {
    y -= 1.2 + ((index - WINNER - 1) / 15) * 4.6 + next() * 3.2;
    heights[index] = y;
  }
  return heights;
}

export const BID_ROW: readonly Point[] = bidRowHeights().map((y, index) => {
  if (index === WINNER) return [73, 125];
  return [index < WINNER ? 13 + index * 6.5 : 91 + (index - WINNER - 1) * 5.9, y];
});

/** 시계에서 왼쪽에 있던 묶음이 낮은 값이 되어 서로 덜 엇갈린다. 묶음 번호 → 투찰 줄 번호다. */
export const SEAT_OF_GROUP: readonly number[] = (() => {
  const place = Array.from({ length: GROUPS }, (_, group) => onDial(80, (group / GROUPS) * TURN));
  const order = place
    .map((_, group) => group)
    .sort((a, b) => place[a]![0] - place[b]![0] || place[b]![1] - place[a]![1]);
  const seats = Array.from({ length: GROUPS }, () => 0);
  order.forEach((group, seat) => (seats[group] = seat));
  return seats;
})();

const dots = KOREA_DOTS.flatMap((row, y) =>
  [...row].flatMap((mark, x) => (mark === '.' ? [] : [{ x, y, near: mark === '#' }]))
);
export const DOT_COUNT = dots.length;

export const MAP_PLACES: readonly TonedPoint[] = dots.map(({ x, y, near }) => ({
  x: 55.5 + x * 4.94,
  y: 26 + y * 4.94,
  tone: near ? 'map-near' : 'map'
}));

/** 왼쪽 위에서 오른쪽 아래로 늦게 움직이는 순서다(0~1). */
export const DOT_ORDER: readonly number[] = (() => {
  const distances = dots.map(({ x, y }) => y * 0.6 + x * 0.4);
  const last = Math.max(...distances);
  return distances.map((distance) => distance / last);
})();

const leftToRight = MAP_PLACES.map((place, index) => ({ key: place.x * 40 + place.y, index }))
  .sort((a, b) => a.key - b.key)
  .map(({ index }) => index);

/** 투찰 줄의 어느 묶음에서 갈라져 나오는지다. 지도 왼쪽 네모가 낮은 값에서 나온다. */
export const DOT_SEATS: readonly number[] = (() => {
  const seats = Array.from({ length: DOT_COUNT }, () => 0);
  leftToRight.forEach((dot, order) => (seats[dot] = Math.floor((order * GROUPS) / DOT_COUNT)));
  return seats;
})();

/** 다시 시계로 모일 때의 묶음이다. 지도에서 선 자리의 각도 순서대로 나눠 가까운 막대로 간다. */
export const DOT_RAYS: readonly number[] = (() => {
  const rays = Array.from({ length: DOT_COUNT }, () => 0);
  MAP_PLACES.map((place, index) => ({
    angle: (Math.atan2(place.x - 100, 100 - place.y) / TURN + 1 + 0.5 / GROUPS) % 1,
    index
  }))
    .sort((a, b) => a.angle - b.angle)
    .forEach(({ index }, order) => (rays[index] = Math.floor((order * GROUPS) / DOT_COUNT)));
  return rays;
})();
