/** @module 책임: 지금 읽는 설치 단계를 정한다. 스크롤을 따라가고, 단계 이름을 눌러 옮겼으면 사람이 다시 움직일 때까지 누른 단계를 지킨다. */
'use client';

import { useEffect, useRef, useState } from 'react';

/** 창 위쪽 이 띠에 걸친 단계를 읽는 것으로 본다. 브라우저가 겹침을 알려 주므로 크기를 직접 재지 않는다. */
const READING_BAND = '0px 0px -70% 0px';
const HAND_MOVES = ['wheel', 'touchmove', 'keydown', 'pointerdown'] as const;

export function useCurrentStep(stepIds: readonly string[]) {
  const [current, setCurrent] = useState(0);
  const held = useRef(false);
  const key = stepIds.join(' ');

  useEffect(() => {
    const steps = key.split(' ').map((id) => document.getElementById(id));
    const inBand = new Set<number>();
    let endShown = false;
    const settle = () => {
      if (held.current) return;
      // 마지막 단계는 창 위 띠까지 올라오지 못할 수 있어, 통째로 보이면 마지막으로 본다. 첫 단계도 띠에 있으면 아직 맨 위다.
      if (endShown && !inBand.has(0)) setCurrent(steps.length - 1);
      else if (inBand.size > 0) setCurrent(Math.max(...inBand));
    };
    const band = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const index = steps.indexOf(entry.target as HTMLElement);
          if (entry.isIntersecting) inBand.add(index);
          else inBand.delete(index);
        }
        settle();
      },
      { rootMargin: READING_BAND }
    );
    const end = new IntersectionObserver(
      ([entry]) => {
        endShown = (entry?.intersectionRatio ?? 0) >= 1;
        settle();
      },
      { threshold: 1 }
    );
    for (const step of steps) if (step !== null) band.observe(step);
    const last = steps.at(-1);
    if (last) end.observe(last);
    const release = () => {
      held.current = false;
    };
    for (const move of HAND_MOVES) window.addEventListener(move, release, { passive: true });
    return () => {
      band.disconnect();
      end.disconnect();
      for (const move of HAND_MOVES) window.removeEventListener(move, release);
    };
  }, [key]);

  function pick(index: number) {
    held.current = true;
    setCurrent(index);
  }

  return { current, pick };
}
