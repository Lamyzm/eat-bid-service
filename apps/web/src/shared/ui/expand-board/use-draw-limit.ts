/**
 * @module 책임: 펼친 칸의 표를 앞에서부터 몇 줄까지 그릴지 정하고, 표의 끝이 한 화면 안으로 가까워지면 그만큼 더 그리게 한다. 읽은 줄을 한 번에 다 그리면 칸을 펼치는 순간 화면이
 * 멈춘다.
 */
'use client';

import { startTransition, useCallback, useState } from 'react';

/** 목록을 담고 흐르는 가장 가까운 상자다. 휴대폰에서는 자료 판이 아니라 칸 전체가 흐르기도 한다(`phoneFlow`). */
function scrollerOf(end: HTMLElement): Element | null {
  for (let box = end.parentElement; box !== null; box = box.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) return box;
  }
  return null;
}

/**
 * 표에 붙은 줄이 많을수록 칸을 펼칠 때 오래 멈춘다. 화면 틀의 `:has()` 규칙 때문에 브라우저는 문서에 요소가 하나 늘 때마다(줄을 붙일 때, 고른 공고를 미리 받아
 * `head`에 붙일 때) 표 전체의 스타일을 다시 계산한다. 그래서 보이는 줄과 그다음 한 화면까지만 둔다.
 *
 * @param atOnce 한 번에 그릴 줄 수다. 판의 한 화면을 채울 만큼으로 정한다.
 * @param of 무엇의 표인지다. 바뀌면 처음부터 다시 나눠 그린다.
 */
export function useDrawLimit(atOnce: number, of: string | null = null) {
  const [drawn, setDrawn] = useState({ of, limit: atOnce });
  if (drawn.of !== of) setDrawn({ of, limit: atOnce });
  const { limit } = drawn;
  const drawMore = useCallback(
    () =>
      startTransition(() => {
        setDrawn({ of, limit: limit + atOnce });
      }),
    [of, limit, atOnce]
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
  return { limit, end, drawMore };
}

export type DrawnRows = ReturnType<typeof useDrawLimit>;
