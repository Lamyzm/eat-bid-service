/**
 * @module 책임: 네모 293개가 세 장면에서 설 차례와 모양(시계 둘레 · 하한선 앞의 투찰 줄 · 전국 지도 · 로고)과, 장면 사이에서 어느 네모가 어디로 가는지의 짝을
 * 한 번 계산해 둔다. 화면 크기를 모르는 비율뿐이고, 화면의 어디에 얼마만 하게 설지는 `replay-places.ts`가 정한다.
 */
import { LOGO_PARTS } from './logo-shape';
import { ELEVEN_O_CLOCK, KOREA_DOTS, OPENINGS_BY_HALF_HOUR } from './replay-data';
import type { Point, Tone } from './replay-shapes';

/** 시계와 투찰 줄에서는 네모가 이 수만큼의 묶음으로 겹쳐 있다가 전국 장면에서 하나씩 흩어진다. */
export const GROUPS = 24;
export const TURN = Math.PI * 2;
export const groupAngle = (group: number) => (group / GROUPS) * TURN;

/** 시계판 반지름과 바늘 둘(시침, 분침), 가운데 못, 둘레 막대의 크기다. 모두 시계의 한 칸을 1로 센다. */
export const FACE_RADIUS = 38;
export const HOUR_HAND = { length: 23, width: 5 } as const;
export const MINUTE_HAND = { length: 32, width: 3 } as const;
export const PIN_RADIUS = 4.4;
export const RAY_WIDTH = 8.8;
export const RAY_START = 44;
export const RAY_RADIUS = 2.7;

/** 낮은 값부터 줄 선 투찰에서 낙찰 자리다. 하한을 넘는 값 가운데 가장 낮다. */
export const WINNER = 7;
/** 투찰 줄에서 그 자리의 색이다. 낙찰 장면의 끝과 전국 장면의 처음이 같은 색이라야 그림이 이어진다. */
export function toneOfSeat(seat: number): Tone {
  if (seat === WINNER) return 'won';
  return seat < WINNER ? 'below' : 'bid';
}
/** 투찰 줄 좌표에서 하한선의 높이와 줄의 폭이다. */
export const FLOOR_Y = 138;
export const ROW_WIDTH = 196;

/** 12시에서 시계 방향으로 `angle`만큼 돈 자리다. 시계 가운데가 (0, 0)이다. */
export function onDial(radius: number, angle: number): Point {
  return [radius * Math.sin(angle), -radius * Math.cos(angle)];
}

const busiest = Math.max(...OPENINGS_BY_HALF_HOUR);
export const RAY_LENGTHS = OPENINGS_BY_HALF_HOUR.map((count) => 5 + (45 * count) / busiest);
export const RAY_TONES = OPENINGS_BY_HALF_HOUR.map((count, index): Tone => {
  if (index === ELEVEN_O_CLOCK) return 'ray-top';
  return count / busiest > 0.2 ? 'ray-mid' : 'ray';
});

/** 보기 좋게 흩어진 투찰 줄이다. 씨앗이 정해져 있어 다시 볼 때도 같다. */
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
/** 투찰 줄에서 가장 높은 값이 하한선 위로 올라간 높이다. */
export const BID_ROW_RISE = FLOOR_Y - Math.min(...BID_ROW.map(([, y]) => y));

/** 시계에서 왼쪽에 있던 묶음이 낮은 값이 되어 서로 덜 엇갈린다. 묶음 번호 → 투찰 줄 번호다. */
export const SEAT_OF_GROUP: readonly number[] = (() => {
  const place = Array.from({ length: GROUPS }, (_, group) => onDial(80, groupAngle(group)));
  const order = place
    .map((_, group) => group)
    .sort((a, b) => place[a]![0] - place[b]![0] || place[b]![1] - place[a]![1]);
  const seats = Array.from({ length: GROUPS }, () => 0);
  order.forEach((group, seat) => (seats[group] = seat));
  return seats;
})();

/** 지도의 네모다. 좌표는 지도 칸 번호이고, 전국 지도는 19칸 × 31칸 안에 선다. */
export const DOTS = KOREA_DOTS.flatMap((row, y) =>
  [...row].flatMap((mark, x) =>
    mark === '.' ? [] : [{ x, y, tone: (mark === '#' ? 'map-near' : 'map') as Tone }]
  )
);
export const DOT_COUNT = DOTS.length;
export const MAP_COLUMNS = 19;
export const MAP_ROWS = 31;

/** 왼쪽 위에서 오른쪽 아래로 늦게 움직이는 순서다(0~1). */
export const DOT_ORDER: readonly number[] = (() => {
  const distances = DOTS.map(({ x, y }) => y * 0.6 + x * 0.4);
  const last = Math.max(...distances);
  return distances.map((distance) => distance / last);
})();

/** 네모를 `key`가 작은 것부터 세워, 줄의 몇 번째인지를 `seat`이 정한 자리로 바꾼다. 네모 번호 → 자리다. */
function seatDots<Seat>(
  key: (dot: (typeof DOTS)[number]) => number,
  seat: (order: number) => Seat
): readonly Seat[] {
  const seats: Seat[] = [];
  DOTS.map((dot, index) => ({ key: key(dot), index }))
    .sort((a, b) => a.key - b.key)
    .forEach(({ index }, order) => (seats[index] = seat(order)));
  return seats;
}
const groupOfOrder = (order: number) => Math.floor((order * GROUPS) / DOT_COUNT);

/** 투찰 줄의 어느 묶음에서 갈라져 나오는지다. 지도 왼쪽 네모가 낮은 값에서 나온다. */
export const DOT_SEATS = seatDots(({ x, y }) => x * 40 + y, groupOfOrder);

/** 다시 시계로 모일 때의 묶음이다. 지도에서 선 자리의 각도 순서대로 나눠 가까운 막대로 간다. */
export const DOT_RAYS = seatDots(
  ({ x, y }) => (Math.atan2(x - 9, 15 - y) / TURN + 1 + 0.5 / GROUPS) % 1,
  groupOfOrder
);

/** 로고의 막대와 점을 채우는 칸이다. 둥근 모서리 밖의 칸은 비워 모인 모양이 로고와 같다. */
function logoCells({ x: left, y: top, width, height, radius }: (typeof LOGO_PARTS)[number]) {
  const cells: Point[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const outX = Math.max(radius - x - 0.5, x + 0.5 - width + radius, 0);
      const outY = Math.max(radius - y - 0.5, y + 0.5 - height + radius, 0);
      if (Math.hypot(outX, outY) <= radius + 0.2) cells.push([left + x + 0.5, top + y + 0.5]);
    }
  }
  return cells;
}

/** 네모마다 로고에서 처음 서 있는 칸의 가운데다. 왼쪽 네모가 막대를, 오른쪽 네모가 점을 채운다. */
export const LOGO_CELLS: readonly Point[] = (() => {
  const [bar, dot] = [logoCells(LOGO_PARTS[0]), logoCells(LOGO_PARTS[1])];
  const inBar = Math.round((DOT_COUNT * bar.length) / (bar.length + dot.length));
  return seatDots(
    ({ x, y }) => x * 40 + y,
    (order) =>
      order < inBar
        ? bar[Math.floor((order * bar.length) / inBar)]!
        : dot[Math.floor(((order - inBar) * dot.length) / (DOT_COUNT - inBar))]!
  );
})();
