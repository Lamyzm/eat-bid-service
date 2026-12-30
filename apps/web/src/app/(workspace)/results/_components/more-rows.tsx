/** @module 책임: 목록 끝에 가까워지면 받은 줄을 이어 붙이거나 다음 쪽을 스스로 읽는다. 다음 쪽을 읽는 단추는 남겨 두어 키보드로도 누르고,
 * 읽지 못했을 때 다시 읽는다. */
'use client';

import { useEffect, useRef } from 'react';

import { cn } from '@/shared/lib/cn';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { MoreRead } from '../_hooks/use-result-auctions';

export function MoreRows({
  more,
  growingFrom
}: {
  readonly more: MoreRead | null;
  /** 받은 줄을 이어 붙이는 중이면 지금까지 붙인 줄 수다. 이 수가 바뀌면 끝이 아직 가까운지 다시 본다. */
  readonly growingFrom?: number;
}) {
  const end = useRef<HTMLDivElement>(null);
  const load = useRef(more?.load);
  useEffect(() => {
    load.current = more?.load;
  });
  const waiting = more?.state === 'idle';
  useEffect(() => {
    if (!waiting || end.current === null) return;
    const root = end.current.closest('[data-slot=tile-sheet-scroll]');
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) load.current?.();
      },
      // 다음 쪽은 한 화면쯤 남았을 때 미리 읽는다. 받은 줄은 바로 붙으므로 끝이 거의 보일 때 붙인다.
      { root, rootMargin: `0px 0px ${growingFrom === undefined ? 600 : 200}px 0px` }
    );
    observer.observe(end.current);
    return () => observer.disconnect();
  }, [waiting, growingFrom]);
  if (more === null) return null;
  return (
    // `relative`는 단추 곁의 숨은 글을 이 안에 둔다. 없으면 통째로 스크롤하는 좁은 칸이 목록의 길이만큼 빈 바탕을 만든다.
    <div
      ref={end}
      className={cn(
        'relative grid justify-items-center gap-2 py-3',
        // 받은 줄은 끝이 보이면 곧바로 붙는다. 높은 창에서 단추가 잠깐 보였다가 아래로 밀려나지 않게 자리만 둔다. 초점이 있는 단추를 숨기면
        // 초점이 사라지므로 그때는 그대로 둔다.
        growingFrom !== undefined && 'not-focus-within:invisible'
      )}
    >
      {more.state === 'failed' ? (
        <p role='alert' className='text-label text-ink-2'>
          공고를 더 불러오지 못했어요
        </p>
      ) : null}
      <LoadingButton
        variant='secondary'
        size='sm'
        loading={more.state === 'loading'}
        onClick={more.load}
      >
        {more.state === 'failed' ? '다시 시도' : '더 보기'}
      </LoadingButton>
    </div>
  );
}
