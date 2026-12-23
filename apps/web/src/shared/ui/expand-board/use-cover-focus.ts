/**
 * @module 책임: 펼친 칸이 화면을 다 덮는 동안(휴대폰·좁은 창) 덮인 머리·바닥글·다른 칸이 초점을 받거나 읽히지 않게 한다. 덮는지는 CSS(`position:
 * fixed`)가 정하고 여기서는 그 결과만 읽는다 — 폭 경계를 두 곳에 적지 않는다.
 */
'use client';

import { useEffect, type RefObject } from 'react';

/** 덮여 있어도 살아 있어야 하는 것이다. 칸 안에서 연 고르기 창과 읽기 도구에 소식을 전하는 자리. */
const STAYS_ALIVE = '[data-base-ui-portal], [aria-live]';

/** 칸에서 `body`까지 올라가며 옆에 있는 것을 모은다. 이미 막혀 있던 것은 우리가 풀지 않게 뺀다. */
function outsideOf(cover: HTMLElement): readonly HTMLElement[] {
  const outside: HTMLElement[] = [];
  for (let node = cover; node.parentElement !== null; node = node.parentElement) {
    if (node === document.body) break;
    for (const sibling of node.parentElement.children) {
      if (sibling === node || !(sibling instanceof HTMLElement)) continue;
      if (!sibling.inert && !sibling.matches(STAYS_ALIVE)) outside.push(sibling);
    }
  }
  return outside;
}

export function useCoverFocus(isOpen: boolean, tile: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const cover = tile.current;
    if (!isOpen || cover === null) return;
    let blocked: readonly HTMLElement[] = [];
    const release = () => {
      for (const element of blocked) element.inert = false;
      blocked = [];
    };
    const sync = () => {
      release();
      if (window.getComputedStyle(cover).position === 'fixed') blocked = outsideOf(cover);
      for (const element of blocked) element.inert = true;
    };
    sync();
    window.addEventListener('resize', sync);
    return () => {
      window.removeEventListener('resize', sync);
      release();
    };
  }, [isOpen, tile]);
}
