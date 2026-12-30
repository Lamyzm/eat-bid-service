/**
 * @module 책임: 그림 한 순간을 이루는 조각(네모·글·바늘·하한선)의 꼴과, 세 장면이 함께 쓰는 때 맞춤·하한선·이름표 만들기를 소유한다.
 */
import { EXAMPLE_FLOOR } from './replay-data';
import type { Tone } from './replay-layout';

export type SceneIndex = 0 | 1 | 2;

/** 시침과 분침의 각도(도)다. */
export interface HandAngles {
  readonly hour: number;
  readonly minute: number;
}

export interface FrameBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly radius: number;
  readonly rotation: number;
  readonly from: Tone;
  readonly to: Tone;
  /** `from`에서 `to`로 얼마나 바뀌었는지다(0~1). */
  readonly blend: number;
}

export interface FrameText {
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly opacity: number;
  readonly weight: 600 | 800;
  readonly tone: 'ray-top' | 'on-won' | 'note';
  readonly align: 'left' | 'center';
  /** 작은 창(휴대폰)에서 글이 설 x다. 창 아래 글이 같은 말을 하는 이름표는 null이고 작은 창에서 접는다. */
  readonly smallX: number | null;
}

/** 그림 왼쪽 끝에서 가로로 그은 하한선이다. */
export interface FloorLine {
  readonly length: number;
  readonly opacity: number;
}

export interface ReplayFrame {
  readonly scene: SceneIndex;
  /** 이 장면이 얼마나 지났는지다(0~1). 장면 막대가 이만큼 찬다. */
  readonly progress: number;
  readonly boxes: readonly FrameBox[];
  readonly texts: readonly FrameText[];
  readonly hands: (HandAngles & { readonly opacity: number }) | null;
  readonly floor: FloorLine | null;
  readonly faceOpacity: number;
  readonly belowFloorOpacity: number;
  /** 창 아래 글을 보일 때인지다. 그림이 자리를 잡기 전에는 글이 결과를 먼저 말하지 않는다. */
  readonly captioned: boolean;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const during = (time: number, start: number, end: number) =>
  clamp((time - start) / (end - start));
export const mix = (from: number, to: number, ratio: number) => from + (to - from) * ratio;
export const easeInOut = (ratio: number) =>
  ratio < 0.5 ? 4 * ratio ** 3 : 1 - (-2 * ratio + 2) ** 3 / 2;
export const easeOut = (ratio: number) => 1 - (1 - ratio) ** 3;
export const easeIn = (ratio: number) => ratio ** 2;

type BoxInput = Omit<FrameBox, 'radius' | 'rotation'> &
  Partial<Pick<FrameBox, 'radius' | 'rotation'>>;

/** 네모의 모서리는 로고 네모와 같은 비율(8칸에 2.5)이다. */
export function box({ radius, rotation = 0, ...input }: BoxInput): FrameBox {
  return { ...input, rotation, radius: radius ?? Math.min(input.width, input.height) * 0.31 };
}

export const floorLabel = (opacity: number): FrameText => ({
  text: `하한 ${EXAMPLE_FLOOR}`,
  x: 64,
  y: 152,
  opacity,
  weight: 600,
  tone: 'note',
  align: 'left',
  smallX: null
});
export const wonLabel = (y: number, opacity: number): FrameText => ({
  text: '낙찰',
  x: 73,
  y,
  opacity,
  weight: 800,
  tone: 'on-won',
  align: 'center',
  smallX: null
});

/** 장면 함수가 채우는 몫이다. 장면 번호와 지난 정도는 부르는 쪽이 붙인다. */
export type SceneFrame = Omit<ReplayFrame, 'scene' | 'progress'>;
