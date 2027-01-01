/** @module 책임: 저장하지 않은 것이 있을 때 새로 고치거나 창을 닫으면 브라우저가 묻게 한다. 통화 결과와 통화 대본이 함께 쓴다(#1693). */
'use client';

import { useEffect, useEffectEvent } from 'react';

/** 이 사이에 떠나려는 것은 번호를 누른 것으로 본다. */
const DIALING_MS = 1000;

export function useUnloadWarning(hasUnsaved: () => boolean): void {
  const warn = useEffectEvent((leaving: BeforeUnloadEvent) => {
    if (hasUnsaved()) leaving.preventDefault();
  });
  useEffect(() => {
    // 전화번호 링크를 누르면 화면은 그대로인데도 브라우저가 떠난다고 알린다.
    let dialedAt = Number.NEGATIVE_INFINITY;
    const dial = ({ target, timeStamp }: MouseEvent) => {
      if (target instanceof Element && target.closest('a[href^="tel:"]')) dialedAt = timeStamp;
    };
    const ask = (leaving: BeforeUnloadEvent) => {
      if (leaving.timeStamp - dialedAt > DIALING_MS) warn(leaving);
    };
    document.addEventListener('click', dial);
    window.addEventListener('beforeunload', ask);
    return () => {
      document.removeEventListener('click', dial);
      window.removeEventListener('beforeunload', ask);
    };
  }, []);
}
