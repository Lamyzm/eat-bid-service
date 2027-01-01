/**
 * @module 책임: 움직이는 그림(1~6번)의 가로세로와, 누를 곳·바뀌는 곳의 자리를 소유한다(#1633). 몸체(`eat-scenes`·`photo-scenes`)와 움직임(`scene-scripts`)이
 * 같은 자리를 읽어, 테와 커서가 서로 다른 곳을 가리키지 않게 한다.
 */
import type { SceneName } from './manual-steps';
import type { PictureBox } from './picture-box';

/** 그림의 원래 크기(px)다. 비율로 자리를 미리 잡아, 그림이 도착해도 아래 글이 밀리지 않는다. */
export const SCENE_SIZES: Readonly<Record<SceneName, readonly [width: number, height: number]>> = {
  login: [1074, 804],
  business: [1074, 921],
  store: [892, 556],
  confirm: [892, 556],
  door: [360, 350],
  fill: [360, 350]
};

/** 웹 스토어 사진은 창보다 조금 길다. 위를 맞추고 아래는 자른다. */
export const STORE_PHOTO = [1200, 612] as const;

export const LOGIN_BUTTON: PictureBox = [0.067, 0.6716, 0.8659, 0.2239];
/** 누른 뒤 `Google로 이동 중`으로 바뀐 단추 사진의 자리다. */
export const LOGIN_GOING: PictureBox = [0.06145, 0.66418, 0.87709, 0.23881];

export const BUSINESS_BUTTON: PictureBox = [0.0503, 0.7659, 0.8994, 0.1561];
export const BUSINESS_NUMBER: PictureBox = [0.02793, 0.44661, 0.94413, 0.21017];
/** 번호를 한 자씩 적은 사진을 세로로 이은 수다. 맨 위는 빈 칸이다. */
export const TYPED_FRAMES = 11;

const [windowWidth, windowHeight] = SCENE_SIZES.store;
/** 사진 높이를 1로 본 자리를 그림 높이를 1로 본 자리로 옮긴 것이다. */
const storeDown = (STORE_PHOTO[1] / STORE_PHOTO[0]) * (windowWidth / windowHeight);
export const STORE_BUTTON: PictureBox = [0.5733, 0.6536 * storeDown, 0.3567, 0.1961 * storeDown];
export const CONFIRM_BUTTON: PictureBox = [0.23096, 0.71585, 0.49107, 0.205];

/** eaT 장면은 그림 단위 360×350에 그린다. */
const eat = (left: number, top: number, width: number, height: number): PictureBox => [
  left / 360,
  top / 350,
  width / 360,
  height / 350
];
export const DOOR_BUTTON = eat(264, 122, 72, 106);
export const FILL_BUTTON = eat(26, 271.25, 218.6, 50);
export const EAT_FIELD = eat(106, 182.4, 128, 42);
