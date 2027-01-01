/**
 * @module 책임: 그림 한 순간을 이루는 조각(네모·원·바늘·띠·글)과 그것을 묶는 겹의 꼴, 그리고 세 장면이 함께 쓰는 때 맞춤을 소유한다.
 */
export type SceneIndex = 0 | 1 | 2;

/** 색의 이름이다. 값은 테마 토큰 `--eb-login-<이름>`에 있다. */
export type Tone =
  | 'tile-opening'
  | 'tile-winner'
  | 'tile-nation'
  | 'ray'
  | 'ray-mid'
  | 'ray-top'
  | 'face'
  | 'hand'
  | 'pin'
  | 'bid'
  | 'below'
  | 'won'
  | 'on-won'
  | 'note'
  | 'floor'
  | 'below-floor'
  | 'map'
  | 'map-near';

export type Point = readonly [x: number, y: number];

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** 가운데(`x`·`y`)를 잡고 놓는 네모다. */
export interface BoxMark {
  readonly kind: 'box';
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
  readonly opacity: number;
}

interface DiscMark {
  readonly kind: 'disc';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly tone: Tone;
  readonly opacity: number;
}

/** 시계 가운데에서 뻗는 바늘이다. */
interface HandMark {
  readonly kind: 'hand';
  readonly x: number;
  readonly y: number;
  readonly angle: number;
  readonly length: number;
  readonly width: number;
  readonly opacity: number;
}

/** 하한선과 그 아래 면이다. 모서리 없는 네모라 왼쪽 위를 잡고 놓는다. */
interface BandMark extends Rect {
  readonly kind: 'band';
  readonly tone: Tone;
  readonly opacity: number;
}

export interface LabelMark {
  readonly kind: 'label';
  readonly text: string;
  readonly x: number;
  readonly y: number;
  readonly size: number;
  readonly weight: 600 | 800;
  readonly tone: Tone;
  readonly align: 'left' | 'center';
  readonly opacity: number;
}

export type Mark = BoxMark | DiscMark | HandMark | BandMark | LabelMark;

/** 둥근 모서리의 칸 하나다. 장면의 그림은 칸 밖으로 나가지 않는다. */
export interface Panel extends Rect {
  readonly radius: number;
}

export interface Layer {
  readonly clip: Panel | null;
  readonly marks: readonly Mark[];
}

/** 시침과 분침의 각도(도)다. */
export interface HandAngles {
  readonly hour: number;
  readonly minute: number;
}

export interface ReplayFrame {
  readonly scene: SceneIndex;
  /** 이 장면이 얼마나 지났는지다(0~1). 장면 막대가 이만큼 찬다. */
  readonly progress: number;
  /** 아래에 깔리는 것부터다. */
  readonly layers: readonly Layer[];
  /** 글을 보일 때인지다. 그림이 자리를 잡기 전에는 글이 결과를 먼저 말하지 않는다. */
  readonly captioned: boolean;
  /** 옆 칸이 다 서서 이름을 보이고 누를 수 있는지다. */
  readonly slotted: boolean;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
export const during = (time: number, start: number, end: number) =>
  clamp((time - start) / (end - start));
export const mix = (from: number, to: number, ratio: number) => from + (to - from) * ratio;
export const easeInOut = (ratio: number) =>
  ratio < 0.5 ? 4 * ratio ** 3 : 1 - (-2 * ratio + 2) ** 3 / 2;
export const easeOut = (ratio: number) => 1 - (1 - ratio) ** 3;
export const easeIn = (ratio: number) => ratio ** 2;
/** 파랑과 호박은 섞으면 탁해져, 움직임의 한가운데에서 빠르게 바꾼다. */
export const snap = (ratio: number) => during(ratio, 0.42, 0.58);

/** 네모의 모서리는 로고 네모와 같은 비율(8칸에 2.5)이다. */
export function box({
  radius,
  rotation = 0,
  blend = 0,
  opacity = 1,
  ...input
}: Pick<BoxMark, 'x' | 'y' | 'width' | 'height' | 'from'> &
  Partial<Pick<BoxMark, 'radius' | 'rotation' | 'to' | 'blend' | 'opacity'>>): BoxMark {
  return {
    kind: 'box',
    to: input.from,
    ...input,
    rotation,
    blend,
    opacity,
    radius: radius ?? Math.min(input.width, input.height) * 0.31
  };
}
