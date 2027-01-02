/** @module 책임: 목록의 끝이 가까워지면 다음 100건을 부른다. 다른 것을 읽는 사이 끝에 닿았으면 그 읽기가 끝난 뒤 부른다. 못 읽었으면 저절로 되풀이하지 않고 단추로 다시 시도한다. */
'use client';

import { useEffect, useRef } from 'react';

import { LoadingButton } from '@/shared/ui/loading-button';

import type { NoticeList } from '../_hooks/use-notice-list';
import './deadline-groups.css';

export function MoreNotices({ list: { notices, more } }: { readonly list: NoticeList }) {
  // 한 쪽을 더 읽어도 끝이 여전히 가까우면 이어 부르게 쪽마다 새로 세운다.
  return more === null ? null : <More key={notices.length} more={more} />;
}

function More({ more }: { readonly more: NonNullable<NoticeList['more']> }) {
  const mark = useRef<HTMLDivElement>(null);
  const load = useRef(more.load);
  useEffect(() => {
    load.current = more.load;
  });
  useEffect(() => {
    const element = mark.current;
    if (element === null || more.failed || more.isReading) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) load.current();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [more.failed, more.isReading]);
  return (
    <div data-slot='notice-more'>
      <div ref={mark} aria-hidden data-slot='notice-more-mark' />
      {more.failed ? <p role='alert'>공고를 더 불러오지 못했어요</p> : null}
      <LoadingButton variant='secondary' loading={more.loading} onClick={more.load}>
        {more.failed ? '다시 시도' : '더 보기'}
      </LoadingButton>
    </div>
  );
}
