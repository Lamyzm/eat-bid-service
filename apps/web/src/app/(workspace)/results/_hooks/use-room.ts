/** @module 책임: 그림이 설 자리의 높이를 rem으로 잰다. 큰 창에서 글자 크기가 함께 커지므로 px로 재면 이름표 간격이 글자와 어긋난다. */
'use client';

import { useCallback, useState } from 'react';

/** 아직 재지 않았으면 null이다. */
export function useRoom(): readonly [(element: HTMLElement | null) => void, number | null] {
  const [room, setRoom] = useState<number | null>(null);
  const measure = useCallback((element: HTMLElement | null) => {
    if (element === null) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry === undefined) return;
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      setRoom(entry.contentRect.height / rem);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [measure, room];
}
