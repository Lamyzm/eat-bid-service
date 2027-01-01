/** @module 책임: 업체 찾기 화면을 읽는 동안 묶음 줄, 지역·품목 칸, 목록 판의 자리를 잡는다(#1676). */
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmsFrame } from '@/app/(admin)/admin/firms/_components/firms-frame';

export function FindScreenSkeleton() {
  return (
    <FirmsFrame
      titleId='firms-title-loading'
      aside={<Skeleton className='h-11 w-64 rounded-control' />}
    >
      <FirmFindSkeleton />
    </FirmsFrame>
  );
}

export function FirmFindSkeleton() {
  return (
    <div className='@container/find grid gap-3' aria-hidden>
      <Skeleton className='h-12 w-full rounded-control @4xl/find:h-11 @4xl/find:w-4/5' />
      <div className='grid items-start gap-3 @4xl/find:grid-cols-[18.5rem_minmax(0,1fr)]'>
        <div className='hidden gap-1 rounded-panel bg-panel p-2 shadow-panel @4xl/find:grid'>
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className='flex h-11 items-center px-2.5'>
              <Skeleton className='h-5 w-full' />
            </div>
          ))}
        </div>
        <div className='@container/panel min-w-0 rounded-panel bg-panel pb-2 shadow-panel'>
          <div className='flex h-16 items-center justify-between gap-3 px-5'>
            <Skeleton className='h-7 w-44' />
            <Skeleton className='h-11 w-20 rounded-control md:w-72' />
          </div>
          <div className='h-12 border-y border-line bg-surface' />
          {Array.from({ length: 9 }, (_, index) => (
            <div
              key={index}
              className='flex h-14 items-center border-line px-5 not-first:border-t @max-2xl/panel:h-28'
            >
              <Skeleton className='h-8 w-full' />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
