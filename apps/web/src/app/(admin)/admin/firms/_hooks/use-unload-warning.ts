/** @module 책임: 저장하지 않은 것이 있을 때 새로 고치거나 창을 닫으면 브라우저가 묻게 한다. 통화 결과와 통화 대본이 함께 쓴다(#1693). */
'use client';

import { useEffect, useEffectEvent } from 'react';

export function useUnloadWarning(hasUnsaved: () => boolean): void {
  const warn = useEffectEvent((leaving: BeforeUnloadEvent) => {
    if (hasUnsaved()) leaving.preventDefault();
  });
  useEffect(() => {
    const ask = (leaving: BeforeUnloadEvent) => warn(leaving);
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, []);
}
