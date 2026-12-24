/** @module 책임: 옆으로 넘기는 그림에서 보이는 폭에 온전히 서는 열의 수와, 양쪽에 가려진 열이 있는지를 잰다. */
'use client';

import { useCallback, useLayoutEffect, useRef, useState } from 'react';

export function useWholeColumns(count: number, columnRem: number) {
  const scroller = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(count);
  const [hidden, setHidden] = useState({ before: false, after: false });
  const look = useCallback(() => {
    const view = scroller.current;
    if (view === null) return;
    const before = view.scrollLeft > 1;
    const after = view.scrollLeft + view.getBoundingClientRect().width < view.scrollWidth - 1;
    setHidden((last) =>
      last.before === before && last.after === after ? last : { before, after }
    );
  }, []);
  useLayoutEffect(() => {
    const view = scroller.current;
    if (view === null) return;
    const measure = () => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const room = Math.floor(view.getBoundingClientRect().width / (columnRem * rem));
      setFit(Math.max(1, Math.min(count, room)));
      look();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    return () => observer.disconnect();
  }, [count, columnRem, look]);
  return { scroller, fit, hidden, look };
}
