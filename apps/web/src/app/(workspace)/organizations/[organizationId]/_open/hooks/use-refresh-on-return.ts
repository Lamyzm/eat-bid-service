/**
 * @module 책임: 공고를 보고 학교 화면으로 돌아왔을 때 서버가 그린 값을 다시 받는다. 값은 공고 상세나 확장에서 공고를 열 때 정해지는데, 뒤로 가기는 떠나기 전에 받은 화면을
 * 그대로 되살린다(ADR 0142).
 */
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

export function useRefreshOnReturn(enabled: boolean) {
  const router = useRouter();
  const left = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    if (left.current) router.refresh();
    left.current = false;
    const onVisible = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      // Next는 떠난 화면을 지우지 않고 숨긴다. 숨길 때 effect를 거두고 돌아오면 다시 돌리므로 여기서 떠난 것을 적어 둔다.
      left.current = true;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [enabled, router]);
}
