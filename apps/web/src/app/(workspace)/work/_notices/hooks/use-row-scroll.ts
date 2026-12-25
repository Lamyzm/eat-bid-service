/** @module 책임: 옆으로 넘치는 줄의 양 끝 표지가 보이는지 읽어 앞뒤로 더 있는지 알리고, 세로 휠과 단추로 넘긴다. 가로 휠이 없는 마우스로도 끝의 칩까지 닿는다. */
'use client';

import { useEffect, useRef, useState } from 'react';

/** 한 번에 칩 두셋을 넘긴다. */
const TURN = 240;

export function useRowScroll() {
  const row = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLElement>(null);
  const last = useRef<HTMLElement>(null);
  const [hidden, setHidden] = useState({ before: false, after: false });
  useEffect(() => {
    if (first.current === null || last.current === null) return;
    const ends = new IntersectionObserver(
      (entries) =>
        setHidden((now) =>
          entries.reduce(
            (next, { target, isIntersecting }) =>
              target === first.current
                ? { ...next, before: !isIntersecting }
                : { ...next, after: !isIntersecting },
            now
          )
        ),
      { root: row.current }
    );
    ends.observe(first.current);
    ends.observe(last.current);
    return () => ends.disconnect();
  }, []);
  const overflows = hidden.before || hidden.after;
  useEffect(() => {
    const node = row.current;
    if (node === null || !overflows) return;
    const turn = (event: WheelEvent) => {
      if (event.deltaX !== 0 || event.ctrlKey) return;
      event.preventDefault();
      node.scrollLeft += event.deltaY;
    };
    // React의 onWheel은 passive라 막지 못한다.
    node.addEventListener('wheel', turn, { passive: false });
    return () => node.removeEventListener('wheel', turn);
  }, [overflows]);
  return {
    row,
    first,
    last,
    hidden,
    turnPage: (step: 1 | -1) => row.current?.scrollBy({ left: step * TURN, behavior: 'smooth' })
  };
}
