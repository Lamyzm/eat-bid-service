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
  readonly openingText: readonly { readonly right: number; readonly bottom: number }[];
  readonly nationText: readonly { readonly right: number; readonly bottom: number }[];
}

const PHONE_TEXT = {
  openingText: [{ right: 128, bottom: 218 }],
  nationText: [{ right: 140, bottom: 153 }]
} as const;

export const WIDE: Places = arrange(WIDE_ROOM);
export const PHONE: Places = arrange(phoneRoom(370, 254));

export const WINDOWS: readonly MeasuredWindow[] = [
  {
    name: '1366×633',
    places: WIDE,
    // 마지막 줄(`59,656건`)은 짧아 그 옆으로 오전 10시 막대가 들어온다.
    openingText: [
      { right: 236, bottom: 256 },
      { right: 106, bottom: 282 }
    ],
    nationText: [{ right: 236, bottom: 213 }]
  },
  { name: '390×664', places: PHONE, ...PHONE_TEXT },
  { name: '320×568', places: arrange(phoneRoom(300, 280)), ...PHONE_TEXT },
  { name: '1366 노트북의 반쪽 683×633', places: arrange(phoneRoom(663, 230)), ...PHONE_TEXT }
];
