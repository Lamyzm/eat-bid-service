/** @module 책임: 결과 명단을 하한 구분선과 낙찰 행이 함께 보이는 자리부터 보이고, 다른 화면에 다녀오면 보던 자리로 돌려놓는다. */
'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

const ROWS_AROUND = 2;

export function useRosterPlace(): RefObject<HTMLUListElement | null> {
  const box = useRef<HTMLUListElement>(null);
  const left = useRef<number | null>(null);
  // 떠난 화면은 자리가 없어(`display: none`) 브라우저가 상자의 스크롤을 버린다.
  useLayoutEffect(() => {
    const element = box.current;
    if (element === null) return;
    element.scrollTop = left.current ?? resultTop(element);
    return () => {
      left.current = element.scrollTop;
    };
  }, []);
  return box;
}

/** 하한 구분선의 두 행 위부터다. 낙찰 행이 그 아래로 벗어나면 보일 만큼만 더 내린다. 재생하는 동안의 명단에는 구분선이 없어 맨 위부터다. */
function resultTop(box: HTMLElement): number {
  const line = box.querySelector('[data-floor]')?.getBoundingClientRect();
  if (line === undefined) return 0;
  const { top, height } = box.getBoundingClientRect();
  const spare = ROWS_AROUND * line.height;
  const award = box.querySelector('[data-awarded]')?.getBoundingClientRect();
  return Math.max(
    line.top - top - spare,
    award === undefined ? 0 : award.bottom - top - height + spare
  );
}
