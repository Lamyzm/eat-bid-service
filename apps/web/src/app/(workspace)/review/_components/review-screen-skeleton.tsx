/** @module 책임: 성적 화면을 처음 여는 동안 실제 화면과 같은 자리(사업장 판의 머리·두 줄·하한 줄·달별 그림)를 같은 순서로 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { ReviewFrame } from './review-frame';

export function ReviewScreenSkeleton() {
  return (
    <ReviewFrame>
      <div aria-hidden className='grid gap-5 rounded-panel bg-card px-7 py-6'>
        <div className='flex items-center justify-between'>
          <Skeleton className='h-8 w-56' />
          <Skeleton className='h-8 w-36 rounded-full' />
        </div>
        <Skeleton className='h-10 w-full' />
        <Skeleton className='h-12 w-full' />
        <Skeleton className='h-12 w-full' />
        <Skeleton className='h-8 w-full' />
        <Skeleton className='mt-4 h-40 w-full' />
      </div>
    </ReviewFrame>
  );
}
