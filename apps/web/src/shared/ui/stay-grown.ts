/**
 * @module 책임: 처음 보일 때 한 번 자란 막대와 시계 고리가 다시 0에서 자라지 않게 한다. 브라우저는 줄이 자리를 바꾸거나 숨었던 칸이 다시 보일 때마다 CSS
 * 애니메이션을 처음부터 돌리는데, 그때는 값이 그대로다(#1289). 표지(`data-grown`)를 보고 애니메이션을 끄는 것은 자라는 것마다의 CSS가 한다.
 */
import type { AnimationEvent } from 'react';

const grown = (bar: Element) => bar.setAttribute('data-grown', '');

/** 자라는 애니메이션을 가진 요소의 `onAnimationEnd`에 건다. 안에 든 글의 애니메이션이 끝난 것은 세지 않는다. */
export function stayGrown({ currentTarget, target }: AnimationEvent<Element>): void {
  if (target === currentTarget) grown(currentTarget);
}

/** `row` 안의 막대를 다 자란 것으로 둔다. 서버가 그린 막대는 화면 코드가 붙기 전에 다 자랄 수 있어, 그때는 `stayGrown`이 불리지 않는다. */
export function keepGrown(row: Element): void {
  row.querySelectorAll('[data-slot="row-fill"]').forEach(grown);
}
