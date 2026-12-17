/**
 * @module 책임: 랜딩 한 구역의 띠(창 폭 바탕색)와 그 안의 화면 틀·구역 제목을 같은 여백과 같은 제목 단으로 세운다. 구역마다 여백과
 * 제목 크기를 따로 고르면 쪽 전체의 리듬이 흩어진다.
 */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { PageFrame } from '@/shared/ui/page-frame';

export function LandingBand({
  id,
  labelledBy,
  tone = 'panel',
  className,
  children
}: {
  /** 메뉴가 가리키는 자리다. 없으면 메뉴에서 가지 않는 구역이다. */
  readonly id?: string;
  readonly labelledBy: string;
  readonly tone?: 'panel' | 'surface';
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div id={id} className={tone === 'surface' ? 'bg-surface' : 'bg-panel'}>
      <PageFrame
        width='flow'
        labelledBy={labelledBy}
        slot={`landing-${labelledBy}`}
        className={cn(
          'gap-10 pt-20 pb-20 md:gap-12 md:pt-28 md:pb-28 lg:gap-14 lg:pt-32 lg:pb-32',
          className
        )}
      >
        {children}
      </PageFrame>
    </div>
  );
}

export function LandingTitle({
  id,
  eyebrow,
  children
}: {
  readonly id: string;
  /** 제목 위 파란 작은 줄이다. 이 구역이 무슨 이야기인지 먼저 말한다. */
  readonly eyebrow: string;
  readonly children: ReactNode;
}) {
  return (
    <div className='flex flex-col gap-3'>
      <p className='text-body font-bold text-brand-strong'>{eyebrow}</p>
      <h2
        id={id}
        className='text-title font-extrabold tracking-tight text-balance md:text-value lg:text-headline'
      >
        {children}
      </h2>
    </div>
  );
}
