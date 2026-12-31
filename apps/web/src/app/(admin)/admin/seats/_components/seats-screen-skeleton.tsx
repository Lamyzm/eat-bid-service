/** @module 책임: 자리 화면을 불러오는 동안 같은 틀(제목·도구 줄·표)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function SeatsScreenSkeleton() {
  return (
    <PageFrame
      width='panels'
      labelledBy='seats-title-loading'
      slot='admin-seats'
      className='gap-5 pt-6 lg:pt-6'
    >
      <PageHeader id='seats-title-loading' title='자리' />
      <div className='grid gap-3'>
        <Skeleton className='h-11 w-full rounded-control sm:w-64' />
        {/* 좁은 폭에서는 `빈 지역도 보기`가 다음 줄로 내려온다. */}
        <Skeleton className='h-11 w-full rounded-control sm:hidden' />
        <Skeleton className='h-10 w-full rounded-control' />
      </div>
      <div className='@container/seats flex min-w-0 flex-col gap-3'>
        <Skeleton className='h-10 w-full rounded-control @4xl/seats:hidden' />
        <div className='grid rounded-panel bg-panel px-4 pt-11'>
          {Array.from({ length: 9 }, (_, index) => (
            <div key={index} className='flex h-15 items-center border-t border-line'>
              <Skeleton className='h-12 w-full' />
            </div>
          ))}
        </div>
      </div>
    </PageFrame>
  );
}
