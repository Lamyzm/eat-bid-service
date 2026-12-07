/**
 * @module 책임: 결과 화면을 처음 여는 동안 실제 화면과 같은 자리(성적 띠·기간 막대·사업장 칸·공고 표)를 같은 순서로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { ResultFrame } from './result-frame';

const ROWS = [0, 1, 2, 3, 4, 5];

export function ResultScreenSkeleton() {
  return (
    <ResultFrame>
      <div aria-hidden className='grid gap-5 rounded-panel bg-card px-7 py-6'>
        <Skeleton className='h-7 w-40' />
        <div className='grid gap-6 sm:grid-cols-2'>
          <Skeleton className='h-28 w-full' />
          <Skeleton className='h-28 w-full' />
        </div>
      </div>
      <div aria-hidden className='grid gap-4'>
        <div className='flex items-center gap-5'>
          <Skeleton className='h-12 w-36 rounded-control' />
          <Skeleton className='h-10 w-64' />
        </div>
        <Skeleton className='h-36 w-full rounded-panel' />
        <div className='grid gap-1 rounded-panel bg-card px-6 py-4'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='my-3 h-9 w-full' />
          ))}
        </div>
      </div>
    </ResultFrame>
  );
}
