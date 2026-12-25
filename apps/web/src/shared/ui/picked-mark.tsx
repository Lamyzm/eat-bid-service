/**
 * @module 책임: 여럿 가운데 고른 하나의 표시(바탕이나 테두리)를 그리고, 다른 것을 고르면 앞자리에서 새 자리로 미끄러져 옮긴다.
 *
 * Motion의 `layoutId`를 쓰지 않는다. 그쪽은 프레임마다 인라인 `style`을 고쳐 써서, 고른 것이 바뀌며 판이 새로 그려지는 동안 함께 끊긴다. 브라우저 기본
 * 애니메이션은 한 번 걸면 합성기가 혼자 옮긴다(#1289).
 */
'use client';

import { useLayoutEffect, useRef, type RefObject } from 'react';

import { cn } from '@/shared/lib/cn';
import { SETTLE_EASING } from '@/shared/lib/settle-curve';
import { pickedMarkTime } from '@/shared/lib/time-policy';

/** 방금 떼어 낸 표시의 자리다. 같은 무리의 표시가 함께 쥔다. */
export type MarkTrail = RefObject<DOMRect | null>;

/** 무리마다 하나씩 만들어 그 무리의 `PickedMark`에 넘긴다. */
export function useMarkTrail(): MarkTrail {
  return useRef<DOMRect | null>(null);
}

/** 고른 것 안에만 둔다. 고른 것이 바뀌면 앞 표시가 떨어지고 새 표시가 붙는다. */
export function PickedMark({
  trail,
  className
}: {
  readonly trail: MarkTrail;
  readonly className: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const mark = ref.current;
    if (mark === null) return;
    const from = trail.current;
    let slide: Animation | undefined;
    if (from !== null) {
      const to = mark.getBoundingClientRect();
      slide = mark.animate(
        { translate: [`${from.left - to.left}px ${from.top - to.top}px`, '0 0'] },
        { duration: pickedMarkTime, easing: SETTLE_EASING }
      );
    }
    return () => {
      // 같은 그림에서 바로 이어 붙은 표시만 이어받는다. 달을 새로 받는 동안처럼 표시가 한동안 없었으면 옛 자리에서 미끄러지지 않는다.
      trail.current = mark.getBoundingClientRect();
      // 떼지 않고 효과만 다시 돌 때(개발 모드의 StrictMode)도 있다. 걸어 둔 움직임을 남기면 다음 효과가 옮기던 중의 자리를 제자리로 재서 움직이지 않는다.
      slide?.cancel();
      queueMicrotask(() => {
        trail.current = null;
      });
    };
  }, [trail]);
  return (
    <span
      ref={ref}
      aria-hidden
      data-slot='picked-mark'
      className={cn('pointer-events-none absolute inset-0', className)}
    />
  );
}
