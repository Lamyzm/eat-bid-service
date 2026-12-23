/** @module 책임: 칸 내용을 읽는 동안의 뼈대를 기본 모습(숫자 한 줄·설명 한 줄)과 펼친 모습(왼쪽 설명·오른쪽 자료 판)에서 같은 자리에 그린다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { TileFull, TileSheet, TileSide } from './tile-full';

export function FaceSkeleton() {
  return (
    <>
      <span data-slot='tile-number' className='flex items-center'>
        <Skeleton className='h-[0.8em] w-24 bg-tile-line' />
      </span>
      <Skeleton className='mt-2 h-4 w-1/2 bg-tile-line' />
    </>
  );
}

const ROWS = [0, 1, 2, 3, 4, 5];

export function FullSkeleton() {
  return (
    <div data-slot='full-skeleton'>
      <TileFull>
        <TileSide>
          <Skeleton className='h-14 w-2/5 bg-tile-line' />
          <Skeleton className='h-4 w-3/5 bg-tile-line' />
        </TileSide>
        <TileSheet title={<Skeleton className='h-5 w-32' />}>
          {ROWS.map((row) => (
            <Skeleton key={row} className='mb-3 h-11 w-full' />
          ))}
        </TileSheet>
      </TileFull>
    </div>
  );
}
