/**
 * @module 책임: 패널이 움직이는 세 가지(판 색이 바뀜, 색 칸이 아래로 펼쳐짐, 펼친 면이 보이도록 내려감)의 시간과 방식을 소유한다. 무엇이 바뀌었는지는
 * render가 정하고, 여기서는 이미 그려진 자리를 움직이기만 한다.
 */

const DURATION_MS = 240;
/** 사이트 펼침판과 같은 속도 곡선이다. */
const SETTLE = 'cubic-bezier(0,0,.38,.9)';
/** 펼친 면 아래나 누른 칸 위에 남기는 틈이다(px). */
const REVEAL_GAP = 12;

/** 판의 바탕색이다. 다시 그리기 전에 읽어 두었다가 `shiftTone`에 넘긴다. */
export function toneColor(root: Element): string {
  return root.ownerDocument.defaultView?.getComputedStyle(root).backgroundColor ?? '';
}

export function shiftTone(root: Element, from: string): void {
  const to = toneColor(root);
  if (from !== to) root.animate([{ backgroundColor: from }, { backgroundColor: to }], { duration: DURATION_MS, easing: 'ease-out' });
}

export function unfold(extension: Element): void {
  extension.animate([{ clipPath: 'inset(0 0 100% 0 round 20px)' }, { clipPath: 'inset(0 0 0 0 round 0)' }], { duration: DURATION_MS, easing: SETTLE });
}

/** 펼친 면이 화면 밖이면 다 보일 만큼만 내린다. 다 담지 못하면 누른 칸을 맨 위에 두어, 무엇을 펼쳤는지 놓치지 않게 한다. */
export function reveal(scroller: Element, tile: Element, extension: Element): void {
  const over = extension.getBoundingClientRect().bottom + REVEAL_GAP - scroller.clientHeight;
  const by = Math.min(over, tile.getBoundingClientRect().top - REVEAL_GAP);
  if (over > REVEAL_GAP && by > 0) scroller.scrollTo({ top: scroller.scrollTop + by, behavior: 'smooth' });
}
