import { arrange, type Places, type ReplayRoom } from '../_replay/utils/replay-places';

/** 1366×633 창에서 CSS가 놓는 자리다. */
export const WIDE_ROOM: ReplayRoom = {
  width: 872,
  height: 601,
  main: { x: 0, y: 0, width: 660, height: 601 },
  next: { x: 670, y: 0, width: 96, height: 601 },
  last: { x: 776, y: 0, width: 96, height: 601 },
  radius: 48,
  slotRadius: 32,
  textSize: 17
};

/** 390×664 창에서 CSS가 놓는 자리다. */
const PHONE_ROOM: ReplayRoom = {
  width: 370,
  height: 254,
  main: { x: 0, y: 0, width: 310, height: 254 },
  next: { x: 316, y: 0, width: 54, height: 124 },
  last: { x: 316, y: 130, width: 54, height: 124 },
  radius: 28,
  slotRadius: 18,
  textSize: 15
};

/** 320×568 창에서 CSS가 놓는 자리다. 글과 그림이 가장 가까이 서는 창이다. */
const SMALL_PHONE_ROOM: ReplayRoom = {
  ...PHONE_ROOM,
  width: 300,
  height: 280,
  main: { x: 0, y: 0, width: 240, height: 280 },
  next: { x: 246, y: 0, width: 54, height: 137 },
  last: { x: 246, y: 143, width: 54, height: 137 }
};

/** 위 창들에서 잰 전국 장면 글의 오른쪽 끝과 아래 끝이다. */
export const NATION_TEXT = {
  wide: { right: 236, bottom: 213 },
  phone: { right: 140, bottom: 153 }
} as const;

export const WIDE: Places = arrange(WIDE_ROOM);
export const PHONE: Places = arrange(PHONE_ROOM);
export const SMALL_PHONE: Places = arrange(SMALL_PHONE_ROOM);
