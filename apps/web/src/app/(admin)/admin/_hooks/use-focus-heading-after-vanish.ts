/**
 * @module 책임: 명령에 성공한 자리가 다시 읽은 뒤 통째로 사라져 초점이 body로 떨어지면, 남는 제목이나 곁의 단추로 초점을 보낸다(연장 취소,
 * 고객 한 명의 계정 켜기·끄기·칸 늘리기, 자리 화면 띠의 다시 시도).
 */
'use client';

import { useEffect, useRef } from 'react';

/**
 * 성공했을 때 `markSucceeded`를 부른다. 성공한 뒤에 사라질 때만 초점을 옮긴다 — 쪽 넘김·개발 모드의 다시 붙이기로 사라질 때까지 제목으로
 * 끌어가지 않는다. 다른 화면으로 옮겨 사라질 때는 그 id의 제목이 없어 아무것도 하지 않는다.
 */
export function useFocusHeadingAfterVanish(fallbackFocusId: string, options?: FocusOptions) {
  const preventScroll = options?.preventScroll ?? false;
  const succeeded = useRef(false);
  useEffect(
    () => () => {
      // 정리는 줄을 지우는 같은 commit 안에서 돈다. 지운 뒤의 초점을 보려고 commit이 끝난 다음 차례로 미룬다.
      queueMicrotask(() => {
        if (!succeeded.current) return;
        if (document.activeElement !== null && document.activeElement !== document.body) return;
        const fallback = document.getElementById(fallbackFocusId);
        // 제목은 초점을 받을 수 있게 만든다. 단추는 이미 받으므로 그대로 둔다. `-1`을 주면 Tab으로 갈 수 없게 된다.
        if (fallback !== null && fallback.tabIndex < 0) fallback.setAttribute('tabindex', '-1');
        fallback?.focus({ preventScroll });
      });
    },
    [fallbackFocusId, preventScroll]
  );
  return () => {
    succeeded.current = true;
  };
}
