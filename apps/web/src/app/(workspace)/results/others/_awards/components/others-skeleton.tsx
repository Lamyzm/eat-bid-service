/** @module 책임: 결과 `내 지역 다른 공고`를 처음 여는 동안 실제 판과 같은 자리(답 상자·조건 줄·줄)를 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function OthersScreenSkeleton() {
  return (
    <div aria-hidden className='rounded-panel bg-panel px-3 pt-3 pb-2 shadow-panel max-sm:px-1'>
      <div className='mx-2 mt-1 h-28 rounded-summary bg-surface' />
      <div className='flex items-center gap-3 p-2 pt-3'>
        <Skeleton className='h-chip w-56 rounded-chip' />
      </div>
      <div className='mt-2 grid'>
        {ROWS.map((index) => (
          <Skeleton key={index} className='my-2 h-6 w-full' />
        ))}
      </div>
    </div>
  );
}
