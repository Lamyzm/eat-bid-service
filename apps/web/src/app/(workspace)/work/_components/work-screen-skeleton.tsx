/**
 * @module 책임: 넣을 공고를 처음 여는 동안 실제 판과 같은 자리(조건 단추·수집 머리·오늘 마감 상자·줄)를 잡는다. 판 안 높이를 실제 판과 같게 두어
 * 목록이 들어와도 위 칸이 밀리지 않게 한다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { WorkFrame } from './work-frame';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

/** 판 하나의 뼈대다. 화면 뼈대와, 조건을 처음 바꿔 읽는 동안의 판 자리가 함께 쓴다. */
export function WorkBoardSkeleton() {
  return (
    <div aria-hidden className='rounded-panel bg-panel px-3 pt-4 pb-2 shadow-panel max-sm:px-1'>
      <div className='-mt-2 flex items-center justify-between gap-3 p-2'>
        <Skeleton className='h-chip w-64 rounded-chip' />
        <Skeleton className='h-chip w-40 rounded-chip' />
      </div>
      <div className='mx-2 mt-4 h-24 rounded-summary bg-surface' />
      <div className='mt-2 grid'>
        {ROWS.map((index) => (
          <Skeleton key={index} className='my-2 h-6 w-full' />
        ))}
      </div>
    </div>
  );
}

export function WorkScreenSkeleton() {
  return (
    <WorkFrame>
      <WorkBoardSkeleton />
    </WorkFrame>
  );
}
