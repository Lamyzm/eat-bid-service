/**
 * @module 책임: 공고 상세와 그 로딩·오류·없음 화면이 함께 쓰는 틀(공통 화면 틀, 결과로 돌아가는 길, 학교 이름 제목과 단계·공고명 줄)을 소유한다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';
import { PageFrame } from '@/shared/ui/page-frame';

export function DetailFrame({
  title,
  phaseText = null,
  subtitle = null,
  children
}: {
  readonly title: ReactNode;
  readonly phaseText?: ReactNode;
  readonly subtitle?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='fill' labelledBy='auction-title' slot='auction-detail' className='gap-4'>
      <div className='grid gap-1'>
        <Link
          href='/today'
          className='inline-flex w-fit items-center gap-0.5 rounded-chip py-1 pr-2 text-label font-semibold text-ink-2 hover:text-ink-1'
        >
          <Icons.chevronLeft aria-hidden className='size-4' />
          결과
        </Link>
        <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
          <h1 id='auction-title' className='text-title font-extrabold tracking-tight'>
            {title}
          </h1>
          {phaseText === null ? null : (
            <p
              data-slot='auction-phase'
              className='text-label font-semibold text-ink-2 tabular-nums'
            >
              {phaseText}
            </p>
          )}
        </div>
        {subtitle === null ? null : <p className='text-body text-ink-2'>{subtitle}</p>}
      </div>
      {children}
    </PageFrame>
  );
}
