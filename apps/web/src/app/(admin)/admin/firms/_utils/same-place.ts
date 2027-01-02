/** @module 책임: 두 누름이 같은 자리에서 나왔는지 가린다. 줄이 밀린 뒤 이어 누른 것과 다른 줄을 새로 누른 것을 나눈다(#1689·#1693). */

/** 손가락은 같은 자리를 눌러도 이만큼 흔들린다(px). */
const PRESS_WOBBLE = 12;

export interface PressPlace {
  readonly clientX: number;
  readonly clientY: number;
}

/** 누름 하나다. 키보드로 누른 것은 자리가 없어 단추로 가린다. */
export interface Press {
  readonly place: PressPlace | null;
  readonly target: EventTarget;
}

/** 키보드로 누르면 브라우저가 `detail`을 0으로 준다. */
export function pressOf(
  event: PressPlace & { readonly detail: number; readonly target: EventTarget }
): Press {
  const { clientX, clientY, target } = event;
  return { place: event.detail === 0 ? null : { clientX, clientY }, target };
}

export function isSamePress(left: Press, right: Press): boolean {
  if (left.place !== null && right.place !== null) return isSamePlace(left.place, right.place);
  return left.place === right.place && left.target === right.target;
}

export function isSamePlace(left: PressPlace, right: PressPlace): boolean {
  return Math.hypot(left.clientX - right.clientX, left.clientY - right.clientY) < PRESS_WOBBLE;
}
