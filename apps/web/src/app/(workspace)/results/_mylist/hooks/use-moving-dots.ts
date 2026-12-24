/**
 * @module 책임: 점의 자리가 바뀌면 지금 보이는 자리에서 새 자리로 한 번 옮겨 그린다. 처음 그릴 때와 값이 그대로일 때는 움직이지 않고, 옮기는 중에 또
 * 바뀌면 그 자리에서 이어진다. 점은 canvas에만 있어 옮기는 동안 화면을 다시 만들지 않는다.
 */
'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

import { dotTravel } from '@/shared/lib/time-policy';

import { fitCanvas, watchCanvas, type Canvas } from '@/app/(workspace)/results/_utils/canvas';
import {
  between,
  departing,
  easeOut,
  isMoving,
  type DotTarget,
  type MovingDot
} from '../utils/moving-dots';

/** @param paint 점과 함께 바뀌는 그림이다. 부르는 쪽이 `useCallback`으로 묶는다. */
export function useMovingDots(
  targets: readonly DotTarget[],
  paint: (canvas: Canvas, dots: readonly MovingDot[]) => void
): RefObject<HTMLCanvasElement | null> {
  const ref = useRef<HTMLCanvasElement>(null);
  const shown = useRef<ReadonlyMap<string, MovingDot>>(new Map());
  useLayoutEffect(() => {
    const element = ref.current;
    if (element === null) return;
    const starts = targets.map((target) => departing(shown.current.get(target.auctionId), target));
    let dots = starts;
    let canvas = fitCanvas(element);
    let frame = 0;
    const draw = () => {
      if (canvas !== null) paint(canvas, dots);
    };
    const arrive = (share: number) => {
      dots = targets.map((target, index) => between(starts[index]!, target, share));
      draw();
    };
    if (targets.some((target, index) => isMoving(starts[index]!, target))) {
      draw();
      let since: number | null = null;
      const step = (now: number) => {
        since ??= now;
        const share = Math.min(1, (now - since) / dotTravel.move);
        arrive(easeOut(share));
        if (share < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    } else arrive(1);
    const unwatch = watchCanvas(element, () => {
      canvas = fitCanvas(element);
      draw();
    });
    return () => {
      cancelAnimationFrame(frame);
      unwatch();
      shown.current = new Map(dots.map((dot) => [dot.auctionId, dot]));
    };
  }, [targets, paint]);
  return ref;
}
