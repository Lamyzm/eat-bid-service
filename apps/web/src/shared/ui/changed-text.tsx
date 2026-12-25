/** @module 책임: 이름처럼 굴릴 숫자가 없는 글이 보는 동안 다른 글로 바뀌면 서서히 세운다. 글이 그대로면 움직이지 않는다(#1289). */
'use client';

import { useLayoutEffect, useRef } from 'react';

import { changedTextTime } from '@/shared/lib/time-policy';

export function ChangedText({ children }: { readonly children: string }) {
  const place = useRef<HTMLSpanElement>(null);
  const shown = useRef(children);
  useLayoutEffect(() => {
    if (shown.current === children) return;
    shown.current = children;
    place.current?.animate({ opacity: [0, 1] }, { duration: changedTextTime, easing: 'ease-out' });
  }, [children]);
  return <span ref={place}>{children}</span>;
}
