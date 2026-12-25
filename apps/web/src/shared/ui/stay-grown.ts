/**
 * @module 책임: 처음 보일 때 한 번 자란 막대와 시계 고리가 다시 0에서 자라지 않게 한다. 브라우저는 줄이 자리를 바꾸거나 숨었던 칸이 다시 보일 때마다 CSS
 * 애니메이션을 처음부터 돌리는데, 그때는 값이 그대로다(#1289). 표지(`data-grown`)를 보고 애니메이션을 끄는 것은 자라는 것마다의 CSS가 한다.
 */
import type { AnimationEvent } from 'react';

const grown = (bar: Element) => bar.setAttribute('data-grown', '');

/** 자라는 애니메이션을 가진 요소에 펼쳐 준다(`{...growsOnce}`). */
export const growsOnce = {
  /** 서버가 그린 막대는 화면 코드가 붙기 전에 다 자랄 수 있고, 그때는 끝난 것을 듣지 못한다. 보이는데 도는 것이 없으면 이미 다 자란 것이다. */
  ref(bar: Element | null): void {
    if (bar === null || bar.getClientRects().length === 0) return;
    // 뒤로 가기로 다시 받은 화면은 첫 움직임을 꺼 두었을 뿐이다. 거기서 펼친 칸은 이제 자란다.
    if (getComputedStyle(bar).animationName === 'none') return;
    if (bar.getAnimations().length === 0) grown(bar);
  },
  /** 안에 든 글의 애니메이션이 끝난 것은 세지 않는다. */
  onAnimationEnd({ currentTarget, target }: AnimationEvent<Element>): void {
    if (target === currentTarget) grown(currentTarget);
  }
};

/** `row` 안의 막대를 다 자란 것으로 둔다. 자라는 도중에 줄이 자리를 바꿔도 0으로 돌아가지 않는다. */
export function keepGrown(row: Element): void {
  row.querySelectorAll('[data-slot="row-fill"]').forEach(grown);
}
