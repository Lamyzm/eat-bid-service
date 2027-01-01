/** @module 책임: 옆으로 넘기는 그림에서 보이는 폭에 온전히 서는 열의 수와 양쪽에 가려진 열이 있는지를 재고, 폭이 바뀌어도 보던 열을 지킨다. */
'use client';

import { useCallback, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';

import { startingLast } from '../_utils/column-window';

export function useWholeColumns({
  count,
  active,
  columnRem,
  stand
}: {
  readonly count: number;
  /** 고른 열이다. 처음 설 때와 stand가 바뀔 때 이 열이 보이게 선다. 그 뒤에 골라도 그림이 저절로 넘어가지는 않는다. */
  readonly active: number;
  readonly columnRem: number;
  readonly stand: string;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ fit: count, width: 0 });
  const { fit, width } = room;
  const [hidden, setHidden] = useState({ before: false, after: false });
  /** 보이는 마지막 열이 몇 번째인지와, 그것을 잰 폭이다. 폭을 재기 전에는 없다. */
  const seen = useRef<{ stand: string; last: number; width: number } | null>(null);
  const begin = useEffectEvent(() => startingLast({ count, fit, active }));
  const look = useCallback(() => {
    const view = scroller.current;
    if (view === null) return;
    // 안의 그림은 새 폭을 한 박자 늦게 따라온다. 그동안 넘친 폭을 세지 않도록 열 폭으로만 셈하고, 몇 픽셀 어긋난 것은 가려진 열로 보지 않는다.
    const first = (view.scrollLeft * fit) / view.getBoundingClientRect().width;
    const before = first > 0.25;
    const after = first + fit < count - 0.25;
    setHidden((last) =>
      last.before === before && last.after === after ? last : { before, after }
    );
  }, [count, fit]);
  useLayoutEffect(() => {
    const view = scroller.current;
    if (view === null) return;
    const measure = () => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const { width } = view.getBoundingClientRect();
      const fit = Math.max(1, Math.min(count, Math.floor(width / (columnRem * rem))));
      setRoom((last) => (last.fit === fit && last.width === width ? last : { fit, width }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(view);
    return () => observer.disconnect();
  }, [count, columnRem]);

  useLayoutEffect(() => {
    const view = scroller.current;
    if (view === null || width === 0) return;
    const last = seen.current?.stand === stand ? seen.current.last : begin();
    seen.current = { stand, last, width };
    view.scrollTo({ left: ((last - fit) * width) / fit });
    look();
  }, [stand, count, fit, width, look]);
  const onScroll = () => {
    const view = scroller.current;
    if (view === null) return;
    // 폭이 바뀌면 브라우저가 먼저 다른 열로 옮긴다. 사람이 넘긴 것이 아니므로 새로 맞출 때까지 적지 않는다.
    if (seen.current !== null && view.getBoundingClientRect().width === seen.current.width)
      seen.current.last = Math.round(fit + (view.scrollLeft * fit) / width);
    look();
  };
  return { scroller, wide: Math.max(1, count / fit), fit, hidden, onScroll };
}
