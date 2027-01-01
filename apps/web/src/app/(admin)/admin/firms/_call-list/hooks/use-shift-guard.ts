/**
 * @module 책임: 업체가 빠지거나 늘어 누르던 자리에 다른 업체가 들어온 뒤, 두 번 누르기의 둘째 누름이 그 업체를 빼거나 고르지 않게 잠깐 버린다(#1689).
 */
'use client';

import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react';

import { useClickGuard } from '@/shared/lib/use-click-guard';

/** 목록 전체를 감싼 자리의 `onClickCapture`에 둔다. */
export function useShiftGuard(count: number): (event: MouseEvent) => void {
  const guard = useClickGuard();
  const before = useRef(count);
  useLayoutEffect(() => {
    if (before.current === count) return;
    before.current = count;
    guard.start();
  }, [count, guard]);
  return useCallback(
    (event) => {
      // 키보드(detail 0)는 줄이 밀려도 초점이 있는 단추를 누른다. 뺀 뒤 초점은 옆 업체의 이름으로 가서 이어 누른 Enter가 그 업체를 빼지 않는다.
      if (event.detail > 0) guard.swallow(event);
    },
    [guard]
  );
}
