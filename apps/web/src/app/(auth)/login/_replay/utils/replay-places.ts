/**
 * @module 책임: 화면에서 잰 칸 셋의 자리를 받아 시계·투찰 줄·지도·로고가 설 곳과 크기를 정한다. 자리는 CSS가 정하고(`opening-replay.css`) 여기서는 그 결과만
 * 읽는다. 글이 차지하는 폭과 높이만은 아래에 글자 크기의 배수로 적어 두므로, `replay-data.ts`의 글이나 `opening-replay.css`의 글 크기를 바꾸면 함께 고친다.
 */
import { LOGO, LOGO_SHARE } from './logo-shape';
import {
  BID_ROW,
  BID_ROW_RISE,
  DOTS,
  FLOOR_Y,
  LOGO_CELLS,
  MAP_COLUMNS,
  MAP_ROWS,
  ROW_WIDTH,
  WINNER,
  onDial
} from './replay-layout';
import type { Point, Rect } from './replay-shapes';

/** 그림이 서는 곳이다. 좌표는 canvas 왼쪽 위에서 잰 CSS 픽셀이다. */
export interface ReplayRoom {
  readonly width: number;
  readonly height: number;
  /** 지금 장면의 큰 칸과, 다음·그다음 장면이 기다리는 좁은 칸 둘이다. */
  readonly main: Rect;
  readonly next: Rect;
  readonly last: Rect;
  readonly radius: number;
  readonly slotRadius: number;
  /** 그림 안 글자의 기본 크기다. */
  readonly textSize: number;
}

/** 시계가 쓰는 칸 수다. `right`는 가운데에서 오른쪽과 아래로 나간 만큼이고, 위로는 오전 11시 막대와 그 이름표까지 더 나간다. */
const DIAL = { width: 128, height: 143, right: 61 } as const;
/** 글에 가까이 가는 두 막대(오전 10시·11시)의 끝이 시계 가운데에서 왼쪽과 위로 나간 칸 수다. */
const RAY_ENDS = [
  { left: 70, top: 44 },
  { left: 51, top: 84 }
] as const;
/** 넓은 창에서 글이 차지하는 폭과 높이를 그림 글자 크기로 센 것이다. 높이는 짧은 마지막 줄(`59,656건`)을 뺀 둘째 줄까지다. */
const WIDE_TEXT = { width: 14.6, height: 15.4 } as const;
/** 좁은 창에서 글이 차지하는 폭을 그림 글자 크기로 센 것이다. 시계 옆 글과 지도 옆 글의 가장 긴 줄이 다르다. */
const PHONE_TEXT_WIDTH = 9.9;
const PHONE_MAP_TEXT_WIDTH = 8.8;
/** 지도가 칸에서 차지하는 폭의 상한이다. 좁은 칸에서도 지도가 칸 밖으로 나가지 않는다. */
const WIDEST_MAP = 0.56;

function dialPlace({ main, textSize }: ReplayRoom, compact: boolean, narrow: boolean) {
  const right = compact ? 12 : textSize * 2;
  const lifted = narrow ? 14 : Math.min(60, main.height * 0.1);
  const bottom = compact ? lifted : textSize * 1.76;
  // 글이 왼쪽 위에 서므로 시계는 오른쪽 아래에 붙이고, 막대마다 글의 오른쪽이나 아래 가운데 한쪽으로는 비켜 서는 크기까지만 키운다.
  const beside = main.width - right - textSize * WIDE_TEXT.width;
  const below = main.height - bottom - textSize * WIDE_TEXT.height;
  const clear = RAY_ENDS.map(({ left, top }) =>
    Math.max(beside / (DIAL.right + left), below / (DIAL.right + top))
  );
  const scale = compact
    ? Math.min(
        (main.height * 0.8) / DIAL.height,
        (main.width - textSize * PHONE_TEXT_WIDTH) / (DIAL.width + 6)
      )
    : Math.min(main.height / 200, (main.width * 0.6) / DIAL.width, ...clear);
  const x = main.x + main.width - DIAL.right * scale - right;
  const y = main.y + main.height - DIAL.right * scale - bottom;
  const at = (radius: number, angle: number): Point => {
    const [dx, dy] = onDial(radius * scale, angle);
    return [x + dx, y + dy];
  };
  return { x, y, scale, at };
}

function rowPlace({ main }: ReplayRoom, compact: boolean) {
  const floorY = main.y + main.height * (compact ? 0.8 : 0.76);
  const scale = (Math.min(main.height, main.width) / 200) * (compact ? 1.05 : 0.92);
  // 위쪽은 칸의 높이에 맞춰 늘이고 아래쪽은 네모 크기에 맞춘다. 낙찰 네모는 하한선 위에 놓인다.
  const rise = (floorY - main.y - main.height * (compact ? 0.12 : 0.11)) / BID_ROW_RISE;
  const winnerSize = 29 * scale;
  const at = (seat: number): Point => {
    const [x, y] = BID_ROW[seat]!;
    const left = main.x + (main.width * x) / ROW_WIDTH;
    if (seat === WINNER) return [left, floorY - winnerSize / 2 - 1];
    return [left, floorY + (y - FLOOR_Y) * (y > FLOOR_Y ? scale * 1.15 : rise)];
  };
  return { floorY, size: 5.6 * scale, winnerSize, dropFrom: floorY - winnerSize * 2.2, at };
}

function mapPlace({ main, textSize }: ReplayRoom, compact: boolean) {
  const tallest = (main.height * (compact ? 0.84 : 0.86)) / MAP_ROWS;
  const room = compact
    ? main.width - 14 - textSize * PHONE_MAP_TEXT_WIDTH
    : main.width * WIDEST_MAP;
  const widest = room / MAP_COLUMNS;
  const cell = Math.min(tallest, widest);
  const [width, height] = [cell * MAP_COLUMNS, cell * MAP_ROWS];
  // 넓은 창에서는 글의 오른쪽에서 가운데쯤 서고, 폭에 걸려 작아졌으면 오른쪽에 붙는다.
  const rightmost = main.x + main.width * 0.96 - width;
  const centered = Math.max(
    main.x + main.width * 0.62 - width / 2,
    main.x + textSize * WIDE_TEXT.width
  );
  const wideLeft = widest < tallest ? rightmost : Math.min(rightmost, centered);
  const left = compact ? main.x + main.width - width - 14 : wideLeft;
  // 폭에 걸려 작아진 지도는 글 아래에 붙인다.
  const spare = main.height - height;
  const top = main.y + (widest < tallest ? spare - main.height * 0.05 : spare / 2);
  const at = (dot: number): Point => {
    const { x, y } = DOTS[dot]!;
    return [left + x * cell, top + (y + 0.5) * cell];
  };
  return { size: cell * 0.91, at };
}

function logoPlace({ width, height }: ReplayRoom) {
  const cell = Math.min(
    (height * LOGO_SHARE.height) / LOGO.height,
    (width * LOGO_SHARE.width) / LOGO.width
  );
  const left = (width - LOGO.width * cell) / 2;
  const top = (height - LOGO.height * cell) / 2;
  const at = (dot: number): Point => {
    const [x, y] = LOGO_CELLS[dot]!;
    return [left + x * cell, top + y * cell];
  };
  return { cell, left, top, at };
}

export function arrange(room: ReplayRoom) {
  // 좁은 칸 둘이 위아래로 서면 휴대폰 꼴이다.
  const compact = room.next.y !== room.last.y;
  return {
    room,
    compact,
    dial: dialPlace(room, compact, room.width < 600),
    row: rowPlace(room, compact),
    map: mapPlace(room, compact),
    logo: logoPlace(room)
  };
}
export type Places = ReturnType<typeof arrange>;
