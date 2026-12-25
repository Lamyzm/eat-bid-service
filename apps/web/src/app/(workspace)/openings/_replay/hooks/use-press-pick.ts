/**
 * @module 책임: 명단의 행을 어느 때에 고를지 정한다. 재생하는 동안 행이 밀려 내려가므로 마우스는 누르는 순간에 고르고, 명단을 밀 수도 있는 손가락은 뗀 뒤에 고른다.
 */
'use client';

import { useRef, type MouseEvent, type PointerEvent } from 'react';

export function usePressPick(pick: () => void) {
  const byMouse = useRef(false);
  return {
    onPointerDown: ({ button, pointerType }: PointerEvent) => {
      byMouse.current = pointerType === 'mouse';
      if (byMouse.current && button === 0) pick();
    },
    // 자판으로 누르면 `detail`이 0이다.
    onClick: ({ detail }: MouseEvent) => {
      if (detail === 0 || !byMouse.current) pick();
    }
  };
}
