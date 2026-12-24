/** @module 책임: canvas를 자리 크기와 화면 배율, 밝게·어둡게에 맞춰 다시 그린다. 무엇을 그릴지는 받은 함수가 정한다. */
'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

import { fitCanvas, watchCanvas, type Canvas } from '@/app/(workspace)/results/_utils/canvas';

/** @param paint 바뀌면 다시 그린다. 부르는 쪽이 `useCallback`으로 묶는다. */
export function useCanvas(paint: (canvas: Canvas) => void): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const repaint = () => {
      const canvas = fitCanvas(element);
      if (canvas !== null) paint(canvas);
    };
    repaint();
    return watchCanvas(element, repaint);
  }, [paint]);
  return ref;
}
