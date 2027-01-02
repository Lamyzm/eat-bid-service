/**
 * @module 책임: 업체가 빠지거나 늘거나 번호가 생겨 묶음을 옮겨, 누르던 자리에 다른 업체가 들어온 뒤 이어 누른 것이 그 업체를 빼거나 고르지 않게 잠깐 버린다(#1689·#1685).
 */
'use client';

import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react';

import type { CallFirm } from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { useRepeatPress } from '@/app/(admin)/admin/firms/_hooks/use-repeat-press';

/** 목록 전체를 감싼 자리의 `onClickCapture`에 둔다. */
export function useShiftGuard(
  firms: readonly Pick<CallFirm, 'id' | 'firm'>[],
  /** 이 화면에서 빼는 중인 업체들이다. */
  leaving: ReadonlySet<string>
): (event: MouseEvent) => void {
  const press = useRepeatPress();
  // 하나를 빼는 사이 다른 업체가 담기면 수는 같다. 차례만 바뀐 것은 `useMoveInPlace`가 맡는다.
  const listed = firms
    .map(({ id, firm }) => `${id}:${firm.phone === null ? 'find' : 'call'}`)
    .toSorted()
    .join();
  const before = useRef(listed);
  const byOthers = useRef(false);
  useLayoutEffect(() => {
    if (before.current === listed) return;
    const [was, now] = [new Set(before.current.split(',')), new Set(listed.split(','))];
    byOthers.current =
      [...was].some((key) => !now.has(key) && !leaving.has(key.split(':')[0] ?? '')) ||
      [...now].some((key) => !was.has(key));
    before.current = listed;
    press.start();
  }, [listed, leaving, press]);
  // 내가 뺀 뒤 다른 줄로 손을 옮겨 누른 것은 이어 누른 것이 아니다. 저절로 밀린 목록에서는 첫 누름도 다른 업체에 떨어진다.
  return useCallback((event) => press.drop(event, byOthers.current), [press]);
}
