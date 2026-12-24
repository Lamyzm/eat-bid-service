/**
 * @module 책임: 돋보기가 보는 곳과 배율을 쥔다. 명단에서 고르면 그 값까지 미끄러지고, 미끄러지는 중에 끌면 그 자리에서 멈춰 손을 따른다. 손으로 옮겼을 때만 명단이
 * 따라 내려가도록 누가 옮겼는지도 함께 돌려준다.
 */
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import type { LensWindow } from '../utils/lens';
import { clampTo } from '../utils/stage';

const GLIDE = 320;

interface Look extends LensWindow {
  /** 명단이 이 자리로 따라와야 하는가다. 명단에서 고른 움직임은 고른 줄이 손 밑에서 달아나지 않게 둔다. */
  readonly follow: boolean;
}

export function useLensWindow(first: LensWindow, domain: readonly [number, number]) {
  const [look, setLook] = useState<Look>({ ...first, follow: true });
  const now = useRef(look.center);
  const frame = useRef(0);
  const [low, high] = domain;
  const stop = useCallback(() => cancelAnimationFrame(frame.current), []);
  useEffect(() => stop, [stop]);

  const place = useCallback((center: number, follow: boolean) => {
    now.current = center;
    setLook((before) => ({ ...before, center, follow }));
  }, []);
  const moveTo = useCallback(
    (center: number) => {
      stop();
      place(clampTo([low, high], center), true);
    },
    [stop, place, low, high]
  );
  const zoomTo = useCallback((span: number) => {
    setLook((before) => ({ ...before, span, follow: true }));
  }, []);
  const glideTo = useCallback(
    (center: number) => {
      stop();
      const from = now.current;
      const to = clampTo([low, high], center);
      const startedAt = performance.now();
      const step = (time: number) => {
        const done = Math.max(0, Math.min(1, (time - startedAt) / GLIDE));
        place(from + (to - from) * (1 - (1 - done) ** 3), false);
        if (done < 1) frame.current = requestAnimationFrame(step);
      };
      frame.current = requestAnimationFrame(step);
    },
    [stop, place, low, high]
  );
  return { look, moveTo, zoomTo, glideTo };
}
