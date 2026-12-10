/**
 * @module 책임: 공고 상세를 처음 여는 동안 실제 화면과 같은 자리(사실 판·사업장 값·값이 놓인 자리·비슷한 공고·명단)를 같은 순서로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { DetailFrame } from './detail-frame';

const ROWS = [0, 1, 2, 3, 4];

export function DetailScreenSkeleton() {
  return (
    <div role='status' aria-label='공고 정보를 불러오는 중' className='contents'>
      <DetailFrame title={<Skeleton className='h-8 w-56' />}>
        <div aria-hidden className='grid gap-4 rounded-panel bg-card px-7 py-5'>
          <div className='grid grid-cols-4 gap-5'>
            <Skeleton className='h-14 w-full' />
            <Skeleton className='h-14 w-full' />
            <Skeleton className='h-14 w-full' />
            <Skeleton className='h-14 w-full' />
          </div>
          <Skeleton className='h-16 w-full' />
        </div>
        <Skeleton aria-hidden className='h-40 w-full rounded-panel' />
        <Skeleton aria-hidden className='h-48 w-full rounded-panel' />
        <Skeleton aria-hidden className='h-44 w-full rounded-panel' />
        <div aria-hidden className='grid gap-1 rounded-panel bg-card px-7 py-5'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='my-2 h-8 w-full' />
          ))}
        </div>
      </DetailFrame>
    </div>
  );
}
