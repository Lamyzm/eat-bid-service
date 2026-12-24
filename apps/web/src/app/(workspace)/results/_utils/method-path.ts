/** @module 책임: 값 방식마다의 도형 — eatbid 추천 마름모, K2 동그라미, B0 네모, V6 세모 — 의 길을 정한다. 색이 모두 청록이라 모양이 방식을 구분한다. 가운데가 원점이고 지름은 10쯤이다. SVG와 canvas가 같은 길을 쓴다. */
import type { ValueMethod } from '@eatbid/contracts/api/v1/me';

export const METHOD_PATH: Readonly<Record<ValueMethod, string>> = {
  selected: 'M0-6L6 0L0 6L-6 0z',
  k2: 'M-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0z',
  b0: 'M-4.5-4.5h9v9h-9z',
  v6: 'M0-5.5L5.5 4.5h-11z'
};
