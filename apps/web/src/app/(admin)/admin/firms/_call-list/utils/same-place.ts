/** @module 책임: 두 누름이 같은 자리에서 나왔는지 가린다. 줄이 밀린 뒤 이어 누른 것과 다른 줄을 새로 누른 것을 나눈다(#1689). */

/** 손가락은 같은 자리를 눌러도 이만큼 흔들린다(px). */
const PRESS_WOBBLE = 12;

export interface PressPlace {
  readonly clientX: number;
  readonly clientY: number;
}

export function isSamePlace(left: PressPlace, right: PressPlace): boolean {
  return Math.hypot(left.clientX - right.clientX, left.clientY - right.clientY) < PRESS_WOBBLE;
}
