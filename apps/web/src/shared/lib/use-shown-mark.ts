/**
 * @module 책임: 이 요소가 지금 보이는 화면의 것인지를 `data-shown`으로 단다. 셸 CSS가 화면이 그린 표지를 `:has()`로 볼 때, Cache Components가 숨겨
 * 보관하는 옛 화면(Activity)의 표지를 빼는 데 쓴다.
 */
'use client';

import { useLayoutEffect, useRef } from 'react';

/**
 * 숨을 때 불리는 effect 정리에서 끄고 다시 보일 때 켠다. 쓰는 요소는 서버 HTML부터 `data-shown='on'`을 함께 그려 첫 그림이 맞게 한다. CSS가 숨김을
 * `[style*='display: none']`으로 알아보게 두지 않는다 — `:has()` 안에 있으면 인라인 style이 바뀔 때마다 문서 전체의 스타일을 다시 셈한다(#1289).
 */
export function useShownMark<Mark extends HTMLElement>() {
  const ref = useRef<Mark>(null);
  useLayoutEffect(() => {
    const mark = ref.current;
    if (mark === null) return;
    mark.dataset.shown = 'on';
    return () => {
      mark.dataset.shown = 'off';
    };
  }, []);
  return ref;
}
