/**
 * @module 책임: 네모 그림의 열 수가 바뀌어 모든 네모가 새 자리에 서면 그림을 서서히 바꾼다. 열 수는 자리의 비를 보고 CSS가 고르므로 그린 뒤에 읽는다.
 */
'use client';

import { useLayoutEffect, useRef } from 'react';

import { changedTextTime } from '@/shared/lib/time-policy';

/** @param grid 그림이 쓸 수 있는 열과 줄 수를 모두 이은 글이다. 이것이 그대로면 열 수도 그대로다. */
export function useFreshPicture(grid: string) {
  const picture = useRef<HTMLDivElement>(null);
  const shown = useRef({ grid: '', columns: '' });
  useLayoutEffect(() => {
    if (picture.current === null || shown.current.grid === grid) return;
    const columns = getComputedStyle(picture.current).getPropertyValue('--columns');
    if (shown.current.grid !== '' && shown.current.columns !== columns)
      picture.current.animate(
        { opacity: [0, 1] },
        { duration: changedTextTime, easing: 'ease-out' }
      );
    shown.current = { grid, columns };
  });
  return picture;
}
