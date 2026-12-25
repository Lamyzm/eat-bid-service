/**
 * @module 책임: 주소 값 하나로 열린 판을, 브라우저 뒤로 가기로 그 값이 주소에서 사라졌을 때 닫는다. 방문 기록을 쌓고 지우는 규칙은 판마다 따로 갖는다.
 */
'use client';

import { useEffect, useEffectEvent } from 'react';

/**
 * 평소에는 nuqs가 뒤로 가기를 듣고 판을 닫는다. 다만 그 듣는 자리는 화면에 늦게 붙는다. 붙기 전에 판을 열고 뒤로 가면 nuqs가 방금 쓴 값을 그대로 쥐고
 * 있어, 주소에 값이 없는데도 판이 열린 채 남는다. 그래서 판이 열려 있는 동안 판도 스스로 듣는다. `close`는 방문 기록을 쌓지 않아야 한다.
 */
export function useCloseOnBack(searchKey: string, open: boolean, close: () => void): void {
  const onBack = useEffectEvent((openedAt: string) => {
    const { pathname, search } = window.location;
    // 다른 화면으로 돌아가면 화면이 통째로 바뀐다. 그 화면의 주소를 건드리지 않는다.
    if (pathname === openedAt && !new URLSearchParams(search).has(searchKey)) close();
  });
  useEffect(() => {
    if (!open) return;
    const openedAt = window.location.pathname;
    const listener = () => onBack(openedAt);
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, [open]);
}
