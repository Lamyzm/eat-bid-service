/**
 * @module 책임: 개찰 전 판 틀의 폭이 낙찰 업체 셋째 칸을 세울 만큼(2400px) 넓은지 잰다. 자리 배치는 CSS 폭 질의가 하고, 이 값은 탭을 돌리는
 * 데만 쓴다 — 같은 경계를 CSS(`pre-screen.css`)와 함께 쓴다.
 */
'use client';

import { useLayoutEffect, useState } from 'react';

/** `pre-screen.css`의 `@container pre-board (width >= 2400px)`와 같은 값이다. */
export const WIDE_BOARD_PX = 2400;

export function useWideBoard() {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    if (node === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWide(entry.contentRect.width >= WIDE_BOARD_PX);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);
  return { attach: setNode, wide };
}
