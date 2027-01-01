/** @module 책임: 화면을 덮은 판이 열려 있을 때 휴대폰의 뒤로 가기가 화면을 떠나지 않고 판만 닫게 방문 기록 한 칸을 쌓고 지운다(#1633). */
import { useEffect, useEffectEvent } from 'react';

export function useBackCloses(open: boolean, close: () => void) {
  const onBack = useEffectEvent(close);
  useEffect(() => {
    if (!open) return;
    let wentBack = false;
    const listener = () => {
      wentBack = true;
      onBack();
    };
    window.history.pushState(null, '');
    window.addEventListener('popstate', listener);
    return () => {
      window.removeEventListener('popstate', listener);
      // 단추로 닫았으면 쌓은 칸을 지운다. 남겨 두면 다음 뒤로 가기가 아무 일도 하지 않는다.
      if (!wentBack) window.history.back();
    };
  }, [open]);
}
