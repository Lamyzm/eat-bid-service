/**
 * @module 책임: 업체가 빠지거나 늘어 누르던 자리에 다른 업체가 들어온 뒤, 이어 누른 것이 그 업체를 빼거나 고르지 않게 잠깐 버린다(#1689).
 */
'use client';

import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react';

import { useClickGuard } from '@/shared/lib/use-click-guard';

import { isSamePlace, type PressPlace } from '../utils/same-place';

/** 목록 전체를 감싼 자리의 `onClickCapture`에 둔다. */
export function useShiftGuard(
  firms: readonly { readonly id: string }[],
  /** 이 화면에서 빼는 중인 업체들이다. */
  leaving: ReadonlySet<string>
): (event: MouseEvent) => void {
  const guard = useClickGuard();
  // 하나를 빼는 사이 다른 업체가 담기면 수는 같다. 차례만 바뀐 것은 `useMoveInPlace`가 맡는다.
  const listed = firms
    .map(({ id }) => id)
    .toSorted()
    .join();
  const before = useRef(listed);
  const byOthers = useRef(false);
  useLayoutEffect(() => {
    if (before.current === listed) return;
    const [was, now] = [new Set(before.current.split(',')), new Set(listed.split(','))];
    byOthers.current =
      [...was].some((id) => !now.has(id) && !leaving.has(id)) ||
      [...now].some((id) => !was.has(id));
    before.current = listed;
    guard.start();
  }, [listed, leaving, guard]);
  const last = useRef<PressPlace | null>(null);
  return useCallback(
    (event) => {
      // 키보드(detail 0)는 줄이 밀려도 초점이 있는 단추를 누른다. 뺀 뒤 초점은 옆 업체의 이름으로 가서 이어 누른 Enter가 그 업체를 빼지 않는다.
      if (event.detail === 0) return;
      const { clientX, clientY } = event;
      const again = last.current !== null && isSamePlace(last.current, event);
      last.current = { clientX, clientY };
      // 내가 뺀 뒤 다른 줄로 손을 옮겨 누른 것은 이어 누른 것이 아니다. 저절로 밀린 목록에서는 첫 누름도 다른 업체에 떨어진다.
      if ((!again && !byOthers.current) || !guard.covers(event)) return;
      guard.swallow(event);
      // 서너 번 이어 눌러도 손이 멈출 때까지 한 번으로 본다.
      if (again) guard.start();
    },
    [guard]
  );
}
