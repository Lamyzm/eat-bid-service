/** @module 책임: 목록 끝에 닿으면 더 이른 묶음을 스스로 받는다. 단추도 남겨 키보드로 닿고, 받지 못했을 때 다시 받는 길이 된다. */
'use client';

import { useEffect, useRef } from 'react';

import { LoadingButton } from '@/shared/ui/loading-button';

import type { EarlierGroups } from '../hooks/use-feed';

export function FeedEnd({ state, load }: EarlierGroups) {
  const end = useRef<HTMLDivElement>(null);
  const idle = state === 'idle';
  useEffect(() => {
    const target = end.current;
    const root = target?.closest('[data-slot=tile-sheet-scroll]');
    if (!idle || target === null || root === null) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some(({ isIntersecting }) => isIntersecting)) load();
      },
      // 끝에서 줄 셋쯤 남았을 때 미리 받아 기다림이 눈에 덜 띄게 한다.
      { root, rootMargin: '0px 0px 200px 0px' }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [idle, load]);
  return (
    <div ref={end} className='flex justify-center py-3'>
      <LoadingButton
        variant='neutral'
        size='md'
        className='max-lg:h-11'
        loading={state === 'loading'}
        loadingLabel='불러오는 중이에요'
        onClick={load}
      >
        {state === 'failed' ? '다시 시도' : '이전 소식 더 보기'}
      </LoadingButton>
    </div>
  );
}
