/**
 * @module 책임: 보는 동안 새것이 맨 위에 붙는 목록이다. 새것은 위에서 들어오고 보던 것은 그만큼 내려간다. 한꺼번에 여럿이 붙어도 한 번만 움직이고, 맨 아래에
 * 이어 붙은 것과 처음부터 있던 것은 움직이지 않는다(#1289).
 *
 * 목록 전체를 한 장으로 밀어, 줄이 몇백 개여도 브라우저 합성기가 혼자 옮긴다. 읽는 중에는 새것을 넣지 않는 일은 부르는 쪽이 한다.
 */
'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { SETTLE_EASING } from '@/shared/lib/settle-curve';
import { arrivedItemTime, changedTextTime } from '@/shared/lib/time-policy';

/** `children`의 요소 하나가 새것 하나다. 저마다 바뀌지 않는 `key`가 있어야 한다. */
export function ArrivingList({ children }: { readonly children: ReactNode }) {
  const list = useRef<HTMLDivElement>(null);
  const shown = useRef<readonly Element[] | null>(null);
  useLayoutEffect(() => {
    if (list.current === null) return;
    const before = shown.current;
    const items = [...list.current.children];
    shown.current = items;
    const [first] = items;
    if (before === null || first === undefined || before.includes(first)) return;
    const kept = items.find((item) => before.includes(item));
    // 보던 것이 하나도 남지 않았으면 밀려 내려갈 것이 없다. 새것만 서서히 선다.
    if (kept === undefined) {
      list.current.animate({ opacity: [0, 1] }, { duration: changedTextTime, easing: 'ease-out' });
      return;
    }
    // 맨 위에 있던 것은 둘째가 되면서 위 테두리가 생긴다. 그 안쪽까지가 밀려난 만큼이다.
    const pushed =
      kept.getBoundingClientRect().top + kept.clientTop - list.current.getBoundingClientRect().top;
    list.current.animate(
      { translate: [`0 ${-pushed}px`, '0 0'] },
      { duration: arrivedItemTime, easing: SETTLE_EASING }
    );
  });
  return (
    <div ref={list} data-slot='arriving-list'>
      {children}
    </div>
  );
}
