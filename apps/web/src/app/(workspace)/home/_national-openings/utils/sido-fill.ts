/** @module 책임: 시도 지도의 칠 단계마다 색을 정한다. 기본 칸의 그림과 펼친 칸의 지도가 같은 짙기로 칠한다. */
import type { FillStep } from './present-openings';

/**
 * 칸의 그림색 하나를 짙기 다섯으로 쓴다. `fill-tile-mark/65`로 적지 않는다 — 그 꼴이 쓰는 `color-mix`를 크롬 109(ADR 0126의 하한)가 몰라, 모든 시도가 가장 짙은
 * 색으로 칠해진다.
 */
export const STEP_FILL: Readonly<Record<FillStep, string>> = {
  5: 'fill-tile-mark',
  4: 'fill-tile-mark [fill-opacity:0.65]',
  3: 'fill-tile-mark [fill-opacity:0.36]',
  2: 'fill-tile-mark [fill-opacity:0.2]',
  1: 'fill-tile-mark [fill-opacity:0.12]'
};

export const PICKED_FILL = 'fill-tile-ink';

/** 응답에 없는 시도(0건)다. */
export const REST_FILL = 'fill-tile-mark [fill-opacity:0.06]';
