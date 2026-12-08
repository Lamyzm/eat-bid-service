/**
 * @module 책임: 학교 화면을 처음 여는 동안 실제 화면과 같은 자리(머리 칸·그래프 판·지난 공고 표)를 같은 순서로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { SchoolFrame } from './school-frame';

const ROWS = [0, 1, 2, 3, 4, 5];

export function SchoolScreenSkeleton() {
  return (
    <SchoolFrame title={<Skeleton className='h-8 w-56' />}>
      <div aria-hidden className='grid grid-cols-4 gap-6 rounded-panel bg-card px-6 py-5'>
        {[0, 1, 2, 3].map((index) => (
          <Skeleton key={index} className='h-20 w-full' />
        ))}
      </div>
      <Skeleton aria-hidden className='h-96 w-full rounded-panel' />
      <div aria-hidden className='grid gap-1 rounded-panel bg-card px-6 py-4'>
        {ROWS.map((index) => (
          <Skeleton key={index} className='my-3 h-9 w-full' />
        ))}
      </div>
    </SchoolFrame>
  );
}
