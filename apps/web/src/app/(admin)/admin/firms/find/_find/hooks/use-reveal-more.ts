/** @module 책임: `더 보기`를 누르면 목록을 늘리고 새로 나온 첫 줄로 초점을 옮긴다. 마지막 `더 보기`는 누르면 사라져 키보드가 갈 곳을 잃는다(#1676). */
'use client';

import { useRef } from 'react';
import { flushSync } from 'react-dom';

/** `lines`는 목록 안에서 줄마다 하나씩 있는, 초점을 받는 것의 선택자다. */
export function useRevealMore<List extends HTMLElement>(lines: string) {
  const list = useRef<List>(null);
  return {
    list,
    /** `from`은 지금 보이는 줄 수다. */
    reveal: (from: number, grow: () => void) => {
      flushSync(grow);
      // 새 첫 줄은 누른 단추가 있던 자리에 나온다. 화면을 옮기지 않는다.
      list.current?.querySelectorAll<HTMLElement>(lines).item(from)?.focus({ preventScroll: true });
    }
  };
}
