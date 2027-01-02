/** @module 책임: 화면을 내리는 동안 읽는 높이에 걸친 사진 번호를 지켜보고, 번호 목록이 위로 지나갔는지도 알려 준다(#1633). */
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import { readingStep, stepOfHash } from '../utils/reading-step';

/** 읽는 높이다. 화면 위에서 40% 자리의 얇은 띠에 걸친 사진을 읽는 것으로 본다. */
const READING_LINE = '-40% 0px -59% 0px';

/** 첫 사진보다 위인지 마지막 사진보다 아래인지 잰다. 맨 위나 맨 아래로 한 번에 가면 그 사이 사진은 읽는 높이에 걸치지 않는다. */
function edgeStep(steps: readonly HTMLElement[], line: number): number | null {
  const [first] = steps;
  const last = steps.at(-1);
  if (first === undefined || last === undefined) return null;
  if (first.getBoundingClientRect().top > line) return 1;
  return last.getBoundingClientRect().bottom < line ? steps.length : null;
}

/** `onPicked`는 사람이 번호를 골랐거나 `#5`로 바로 열었을 때 그 번호를 알려 준다. */
export function useReadingStep(onPicked: (no: number) => void) {
  const root = useRef<HTMLDivElement>(null);
  const index = useRef<HTMLElement>(null);
  const [now, setNow] = useState(1);
  const [passed, setPassed] = useState(false);
  const picked = useRef<number | null>(null);
  const pick = (no: number) => {
    picked.current = no;
    setNow(no);
    onPicked(no);
  };
  /** 주소의 번호는 처음 한 번만 고른다. 다른 화면에 갔다가 돌아오면 effect가 다시 돌지만, 그때는 읽던 자리가 먼저다. */
  const opened = useRef(false);
  const pickOpened = useEffectEvent((last: number) => {
    if (opened.current) return;
    opened.current = true;
    const no = stepOfHash(window.location.hash, last);
    if (no !== null) pick(no);
  });

  useEffect(() => {
    const steps = [...(root.current?.querySelectorAll<HTMLElement>('[data-step]') ?? [])];
    /** 맨 위와 맨 아래를 한 번에 오가면 사진은 하나도 걸치지 않는다. 끝 칸이 들고 나는 것으로 그때를 안다. */
    const tail = root.current?.querySelector('[data-slot="manual-tail"]') ?? null;
    const onLine = new Set<number>();
    pickOpened(steps.length);
    const reading = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          if (target === tail) continue;
          const no = Number((target as HTMLElement).dataset.step);
          if (isIntersecting) onLine.add(no);
          else onLine.delete(no);
        }
        const line = entries[0]?.rootBounds?.top;
        const edge = line === undefined ? null : edgeStep(steps, line);
        setNow((before) =>
          readingStep({ onLine: [...onLine], picked: picked.current, before, edge })
        );
      },
      { rootMargin: READING_LINE }
    );
    for (const step of steps) reading.observe(step);
    if (tail !== null) reading.observe(tail);
    return () => reading.disconnect();
  }, []);

  useEffect(() => {
    const list = index.current;
    if (list === null) return;
    const above = new IntersectionObserver(([entry]) => {
      if (entry === undefined) return;
      setPassed(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
    });
    above.observe(list);
    return () => above.disconnect();
  }, []);

  return {
    root,
    index,
    now,
    /** 번호 목록이 화면 위로 지나갔다. 좁은 창에서 떠 있는 단추를 보일 때다. */
    passed,
    pick
  };
}
