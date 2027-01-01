/**
 * @module 책임: 달마다 선 그림에서 짚은 달을 알린다. 짚는 것은 움직이는 마우스뿐이다 — 손가락은 누른 일만 남기고, 손을 뗀 뒤에 짚은 달이 남지 않는다. 홈과 공고 상세의 달
 * 그림이 함께 쓴다.
 */

/**
 * `onPointerMove`에 건다. 칸이 펼쳐지며 멈춘 마우스 밑으로 들어온 달에도 `pointerenter`는 일어나, 방금 누른 달 대신 그 달의 숫자가 보인다. @param month 견준 공고가 없는
 * 달은 짚어도 고르지 않은 것과 같아 null이다.
 */
export function pointByMouse(month: string | null, onPoint: (month: string | null) => void) {
  return ({ pointerType }: { readonly pointerType: string }) => {
    if (pointerType === 'mouse') onPoint(month);
  };
}
