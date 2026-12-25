/** @module 책임: 그림이 설 자리의 너비를 rem으로 잰다. 큰 창에서 글자가 함께 커지므로 px로 재면 줄의 이름표와 점의 자리가 어긋난다. */
'use client';

import { useCallback, useState } from 'react';
import { flushSync } from 'react-dom';

/** 아직 재지 않았으면 null이다. */
export function useRemWidth(): readonly [(element: HTMLElement | null) => void, number | null] {
  const [width, setWidth] = useState<number | null>(null);
  const measure = useCallback((element: HTMLElement | null) => {
    if (element === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) return;
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      // 크기는 화면에 그리기 직전에 알려 온다. 그 자리에서 그려야 높이 0인 그림이 먼저 보이고 아래가 밀리는 일이 없다.
      flushSync(() => setWidth(entry.contentRect.width / rem));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [measure, width];
}
