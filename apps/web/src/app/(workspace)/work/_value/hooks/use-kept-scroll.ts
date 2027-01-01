/**
 * @module 책임: 표에서 사업장 하나의 목록으로 갔다가 돌아오면 표를 보던 자리에 다시 세운다. 그사이 거름을 바꿨으면 다른 공고의 표이므로 맨 위부터 보인다.
 */
'use client';

import { useCallback, useRef } from 'react';

/** 표와 함께 사라지지 않는 부품이 부르고, 돌려준 ref를 표 안에 단다. */
export function useKeptScroll(
  condition: string | null
): (element: HTMLElement | null) => (() => void) | undefined {
  const kept = useRef<{
    box: HTMLElement | null;
    condition: string | null;
    top: number;
    left: number;
  }>({ box: null, condition, top: 0, left: 0 });
  return useCallback(
    (element) => {
      const box = element?.closest<HTMLElement>(`[data-slot='tile-sheet-scroll']`);
      if (!box) return undefined;
      const { top, left } = kept.current;
      // 같은 표에 ref만 다시 붙을 때는 그사이 초점이 민 자리를 되돌리지 않는다.
      if (kept.current.box !== box && kept.current.condition === condition)
        box.scrollTo({ top, left, behavior: 'instant' });
      const keep = () => {
        kept.current = { box, condition, top: box.scrollTop, left: box.scrollLeft };
      };
      keep();
      box.addEventListener('scroll', keep, { passive: true });
      return () => box.removeEventListener('scroll', keep);
    },
    [condition]
  );
}
