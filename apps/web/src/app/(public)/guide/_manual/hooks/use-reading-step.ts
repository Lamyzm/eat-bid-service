/** @module 책임: 화면을 내리는 동안 읽는 높이에 걸친 사진 번호를 지켜보고, 번호 목록이 위로 지나갔는지도 알려 준다(#1633). */
import { useEffect, useRef, useState } from 'react';

import { readingStep } from '../utils/reading-step';

/** 읽는 높이다. 화면 위에서 40% 자리의 얇은 띠에 걸친 사진을 읽는 것으로 본다. */
const READING_LINE = '-40% 0px -59% 0px';

export function useReadingStep() {
  const root = useRef<HTMLDivElement>(null);
  const index = useRef<HTMLElement>(null);
  const [now, setNow] = useState(1);
  const [passed, setPassed] = useState(false);
  const picked = useRef<number | null>(null);

  useEffect(() => {
    const steps = root.current?.querySelectorAll<HTMLElement>('[data-step]') ?? [];
    const onLine = new Set<number>();
    const reading = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const no = Number((target as HTMLElement).dataset.step);
          if (isIntersecting) onLine.add(no);
          else onLine.delete(no);
        }
        setNow((before) => readingStep({ onLine: [...onLine], picked: picked.current, before }));
      },
      { rootMargin: READING_LINE }
    );
    for (const step of steps) reading.observe(step);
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
    pick: (no: number) => {
      picked.current = no;
      setNow(no);
    }
  };
}
