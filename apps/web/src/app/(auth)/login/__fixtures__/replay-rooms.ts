import { arrange, type Places, type ReplayRoom } from '../_replay/utils/replay-places';

/** 넓은 꼴에서 CSS가 칸 셋을 놓는 자리다. 배율이 1인 창의 것이다. */
function wideRoom(width: number, height: number): ReplayRoom {
  const slot = { y: 0, width: 96, height };
  return {
    width,
    height,
    main: { x: 0, y: 0, width: width - 212, height },
    next: { ...slot, x: width - 202 },
    last: { ...slot, x: width - 96 },
    radius: 48,
    slotRadius: 32,
    textSize: 17
  };
}
/** 1366×633 창이다. */
export const WIDE_ROOM = wideRoom(872, 601);

/** 좁은 꼴에서 CSS가 칸 셋을 놓는 자리다. 글자 크기는 휴대폰의 것이다. */
function phoneRoom(width: number, height: number): ReplayRoom {
  const slot = { x: width - 54, width: 54, height: (height - 6) / 2 };
  return {
    width,
    height,
    main: { x: 0, y: 0, width: width - 60, height },
    next: { ...slot, y: 0 },
    last: { ...slot, y: slot.height + 6 },
    radius: 28,
    slotRadius: 18,
    textSize: 15
  };
}

/** 창마다 그림이 서는 곳과, 그 창에서 잰 글 덩이의 오른쪽 끝·아래 끝이다. 글은 모두 칸의 왼쪽 위에서 시작한다. */
interface MeasuredWindow {
  readonly name: string;
  readonly places: Places;
  /** 장면 차례대로다. */
  readonly texts: readonly (readonly { readonly right: number; readonly bottom: number }[])[];
}

const WIDE_TEXTS: MeasuredWindow['texts'] = [
  // 마지막 줄(`59,656건`)은 짧아 그 옆으로 오전 10시 막대가 들어온다.
  [
    { right: 236, bottom: 256 },
    { right: 107, bottom: 282 }
  ],
  [{ right: 236, bottom: 214 }],
  [{ right: 236, bottom: 213 }]
];
const PHONE_TEXTS: MeasuredWindow['texts'] = [
  [{ right: 128, bottom: 218 }],
  // 마지막 두 줄(`투찰 가운데`·`가장 낮아요`)은 짧다.
  [
    { right: 144, bottom: 135 },
    { right: 81, bottom: 174 }
  ],
  [{ right: 140, bottom: 153 }]
];

export const WIDE: Places = arrange(WIDE_ROOM);
export const PHONE: Places = arrange(phoneRoom(370, 254));

export const WINDOWS: readonly MeasuredWindow[] = [
  { name: '1366×633', places: WIDE, texts: WIDE_TEXTS },
  // 큰 칸이 가장 좁은 넓은 꼴이라 11시 막대와 지도가 글에 가장 가까이 온다.
  { name: '1200×630', places: arrange(wideRoom(744, 598)), texts: WIDE_TEXTS },
  { name: '1200×560', places: arrange(wideRoom(744, 528)), texts: WIDE_TEXTS },
  { name: '390×664', places: PHONE, texts: PHONE_TEXTS },
  { name: '320×568', places: arrange(phoneRoom(300, 280)), texts: PHONE_TEXTS },
  { name: '1366 노트북의 반쪽 683×633', places: arrange(phoneRoom(663, 230)), texts: PHONE_TEXTS }
];
