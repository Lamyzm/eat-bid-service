/**
 * @module 책임: 읽은 줄을 앞에서부터 나눠 그리고, 목록 끝이 한 화면 안으로 가까워지면 이어 그린다. 한 쪽(120줄)을 한 번에 그리면 칸을 펼치는 순간 화면이 멈춘다.
 */
'use client';

import { startTransition, useCallback, useDeferredValue, useState } from 'react';

/** 한 번에 그릴 줄 수다. 판의 한 화면은 여덟 줄 남짓이다(`missed.css`의 `--compared-row`). */
const ROWS_AT_ONCE = 12;

/** 목록이 흐르는 상자다. 휴대폰에서는 자료 판이 아니라 칸 전체가 흐른다(`phoneFlow`). */
function scrollerOf(end: HTMLElement): Element | null {
  const sheet = end.closest('[data-slot=tile-sheet-scroll]');
  if (sheet === null || getComputedStyle(sheet).overflowY !== 'visible') return sheet;
  return sheet.closest('[data-slot=tile-body]');
}

/**
 * 표에 붙은 줄이 많을수록 칸을 펼칠 때 오래 멈춘다. 화면 틀의 `:has()` 규칙 때문에 브라우저는 문서에 요소가 하나 늘 때마다(줄을 붙일 때, 고른 공고를 미리 받아
 * `head`에 붙일 때) 표 전체의 스타일을 다시 계산한다. 그래서 보이는 줄과 그다음 한 화면까지만 둔다.
 */
export function useDrawnRows<Row>(rows: readonly Row[]) {
  const ready = useDeferredValue(rows);
  const [limit, setLimit] = useState(ROWS_AT_ONCE);
  const drawMore = useCallback(
    () =>
      startTransition(() => {
        setLimit(limit + ROWS_AT_ONCE);
      }),
    [limit]
  );
  /** 목록 바로 아래 자리의 ref다. 줄을 붙일 때마다 다시 지켜봐, 아직 가까우면 또 붙인다. */
  const end = useCallback(
    (place: HTMLElement | null) => {
      if (place === null) return;
      const observer = new IntersectionObserver(
        (entries) => {
          // 화면이 바쁘면 알림이 밀려 여럿이 함께 온다. 마지막이 지금이다. 처음 것만 보면 끝에 닿은 것을 놓쳐 더 그리지 않는다.
          if (entries.at(-1)?.isIntersecting) drawMore();
        },
        { root: scrollerOf(place), rootMargin: '0px 0px 100% 0px' }
      );
      observer.observe(place);
      return () => observer.disconnect();
    },
    [drawMore]
  );
  const isAll = limit >= ready.length;
  return { drawn: isAll ? ready : ready.slice(0, limit), isAll, end, drawMore };
}
