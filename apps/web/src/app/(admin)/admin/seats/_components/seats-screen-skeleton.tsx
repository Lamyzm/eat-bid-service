/**
 * @module 책임: 자리 화면을 불러오는 동안 같은 틀(제목·지역 없는 고객 띠·고른 고객 띠·도구 줄·표)의 자리를 잡는 뼈대를 그린다. 고른 고객 띠는 주소에 고객이 있을 때만 있다.
 */
'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

import { PickedBandSkeleton } from '../_board/components/picked-band';
import { UnplacedBandSkeleton } from '../_unplaced/components/unplaced-band';

export function SeatsScreenSkeleton() {
  return (
    <PageFrame
      width='panels'
      labelledBy='seats-title-loading'
      slot='admin-seats'
      className='gap-5 pt-6 lg:pt-6'
    >
      <PageHeader id='seats-title-loading' title='자리' />
      <UnplacedBandSkeleton />
      <Suspense fallback={null}>
        <PickedPlace />
      </Suspense>
      <div className='@container/tools'>
        <div className='grid gap-3'>
          <Skeleton className='h-11 w-full rounded-control @2xl/tools:w-64' />
          {/* 좁은 폭에서는 `빈 지역도 보기`가 다음 줄로 내려온다. */}
          <Skeleton className='h-11 w-full rounded-control @2xl/tools:hidden' />
          {/* 시도 단추는 중간 폭에서 두 줄이 된다. */}
          <Skeleton className='h-10 w-full rounded-control @lg/tools:h-21 @5xl/tools:h-10' />
        </div>
      </div>
      <div className='@container/seats flex min-w-0 flex-col gap-3'>
        <Skeleton className='h-10 w-full rounded-control @4xl/seats:hidden' />
        <div className='grid rounded-panel bg-panel px-4 pt-11'>
          {Array.from({ length: 9 }, (_, index) => (
            <div
              key={index}
              className='flex h-16 items-center border-t border-line @4xl/seats:h-15'
            >
              <Skeleton className='h-12 w-full' />
            </div>
          ))}
        </div>
      </div>
    </PageFrame>
  );
}

function PickedPlace() {
  return useSearchParams().has('customer') ? <PickedBandSkeleton /> : null;
}
