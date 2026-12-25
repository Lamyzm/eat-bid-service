/** @module 책임: 결과 명단을 하한 구분선의 두 행 위부터 보이고, 다른 화면에 다녀오면 보던 자리로 돌려놓는다. */
'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

const ROWS_ABOVE = 2;

export function useRosterPlace(): RefObject<HTMLUListElement | null> {
  const box = useRef<HTMLUListElement>(null);
  const left = useRef<number | null>(null);
  // 떠난 화면은 자리가 없어(`display: none`) 브라우저가 상자의 스크롤을 버린다.
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    element.scrollTop = left.current ?? floorTop(element);
    return () => {
      left.current = element.scrollTop;
    };
  }, []);
  return box;
}

/** 재생하는 동안의 명단에는 구분선이 없어 맨 위부터다. */
function floorTop(box: HTMLElement): number {
  const line = box.querySelector('[data-floor]')?.getBoundingClientRect();
  if (line === undefined) return 0;
  return line.top - box.getBoundingClientRect().top - ROWS_ABOVE * line.height;
}
