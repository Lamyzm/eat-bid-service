/** @module 책임: 전국 개찰의 움직임이 함께 쓰는 셈 — 0과 1 사이로 자르기, 두 값의 사이, 빨라졌다 느려지기 — 을 갖는다. */

/** 0보다 작으면 0, 1보다 크면 1이다. */
export const share = (value: number): number => Math.min(1, Math.max(0, value));

export const between = (from: number, to: number, mix: number): number => from + (to - from) * mix;

export const clampTo = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, value));

export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export const easeOut = (t: number): number => 1 - (1 - t) ** 4;
