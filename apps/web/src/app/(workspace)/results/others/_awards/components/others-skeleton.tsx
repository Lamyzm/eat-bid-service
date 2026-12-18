/** @module 책임: 결과 `내 지역 다른 공고`를 처음 여는 동안 실제 화면과 같은 자리(머리 판, 판의 주인공·도구 줄·표 줄)를 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { ResultsHead } from '@/app/(workspace)/results/_components/results-head';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function OthersScreenSkeleton() {
  return (
    <>
      <ResultsHead tab='others' meta={null} />
      <div aria-hidden className='rounded-summary bg-panel pb-3 shadow-panel'>
        <div className='px-5 pt-5 pb-1'>
          <Skeleton className='h-5 w-24' />
          <Skeleton className='mt-1 h-10 w-28' />
          <Skeleton className='mt-1 h-5 w-80' />
        </div>
        <div className='flex gap-2 px-5 pt-4'>
          <Skeleton className='h-10 w-32 rounded-control' />
          <Skeleton className='h-10 w-60 rounded-control' />
        </div>
        <div className='mt-2 grid px-5'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='my-3 h-7 w-full' />
          ))}
        </div>
      </div>
    </>
  );
}
