/** @module 책임: 화면을 덮은 판이 열려 있을 때 휴대폰의 뒤로 가기가 화면을 떠나지 않고 판만 닫게 방문 기록 한 칸을 쌓고 지운다(#1633). */
import { useEffect, useEffectEvent, useRef } from 'react';

import { historyBack } from '@/shared/lib/visit-history';

/** 판 안에는 다른 화면으로 가는 링크를 두지 않는다. 판이 닫힐 때 쌓은 칸을 지우려고 뒤로 가므로 그 이동이 되돌려진다. */
export function useBackCloses(open: boolean, close: () => void) {
  const onBack = useEffectEvent(close);
  const next = useRef<string | null>(null);
  useEffect(() => {
    if (!open) return;
    // 주소에 `#5`가 있으면 브라우저가 이 칸으로 돌아올 때 5번 그림으로 다시 내려간다. 읽던 자리에 그대로 있게 돌아올 때까지 끈다.
    const restoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    window.history.pushState(null, '');
    // 크롬은 popstate를 알린 바로 뒤에 `#5`로 내려간다. 그 일이 지나간 다음 장면에서 되돌리고 고른 자리로 간다.
    const returned = () =>
      requestAnimationFrame(() => {
        window.history.scrollRestoration = restoration;
        if (next.current !== null) window.location.assign(next.current);
        next.current = null;
      });
    let wentBack = false;
    const listener = () => {
      wentBack = true;
      returned();
      onBack();
    };
    window.addEventListener('popstate', listener);
    return () => {
      window.removeEventListener('popstate', listener);
      if (wentBack) return;
      // 단추로 닫았으면 쌓은 칸을 지운다. 남겨 두면 다음 뒤로 가기가 아무 일도 하지 않는다.
      void historyBack().then(returned);
    };
  }, [open]);
  return {
    /** 판을 닫고 이 화면의 다른 자리(`#12`)로 간다. 닫기 바로 전에 부른다. */
    leaveTo: (hash: string) => {
      next.current = hash;
    }
  };
}
