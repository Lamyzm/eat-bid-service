/**
 * @module 책임: 공고를 보고 학교 화면으로 돌아왔을 때 서버가 그린 값을 다시 받는다. 값은 공고 상세나 확장에서 공고를 열 때 정해지는데, 뒤로 가기는 떠나기 전에 받은 화면을
 * 그대로 되살린다(ADR 0142).
 */
'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

import { unopenedValueRefreshGap } from '@/shared/lib/time-policy';

export function useRefreshOnReturn(enabled: boolean) {
  const router = useRouter();
  const wanted = useRef(enabled);
  const left = useRef(false);
  useEffect(() => {
    wanted.current = enabled;
  }, [enabled]);
  // Next는 떠난 화면을 지우지 않고 숨긴다. 숨길 때 effect를 거두고 돌아오면 다시 돌린다. `enabled`가 바뀐 것을 떠난 것으로 읽지 않게 따로 둔다.
  useEffect(() => {
    // 망이 없을 때 다시 받으면 Next가 문서 이동으로 물러서 보던 화면이 사라진다.
    if (left.current && wanted.current && navigator.onLine) router.refresh();
    left.current = false;
    return () => {
      left.current = true;
    };
  }, [router]);
  useEffect(() => {
    if (!enabled) return;
    let refreshedAt = Number.NEGATIVE_INFINITY;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      const now = performance.now();
      if (now - refreshedAt < unopenedValueRefreshGap) return;
      refreshedAt = now;
      router.refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled, router]);
}
