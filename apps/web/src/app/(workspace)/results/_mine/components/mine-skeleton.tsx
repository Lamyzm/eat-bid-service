/**
 * @module 책임: 결과 `내 공고`를 처음 여는 동안 실제 화면과 같은 자리(머리 판의 제목·탭·오늘 줄, 내 공고 판의 달 칩·주인공·도구 줄·공고 줄)를
 * 잡는다. 머리 판과 주인공 높이를 실제와 같게 두어 장부가 들어와도 아래 칸이 밀리지 않게 한다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { ResultsHead } from '@/app/(workspace)/results/_components/results-head';

const ROWS = [0, 1, 2, 3, 4];

export function MineScreenSkeleton() {
  return (
    <>
      <ResultsHead tab='mine' meta={null}>
        <div aria-hidden className='mt-4 flex h-10 items-center gap-4'>
          <Skeleton className='h-5 w-80' />
        </div>
      </ResultsHead>
      <div aria-hidden className='rounded-summary bg-panel pb-3 shadow-panel'>
        <div className='flex gap-1 px-2 pt-5'>
          <Skeleton className='h-8 w-56 rounded-row' />
        </div>
        <div className='px-5 pt-3 pb-1'>
          <Skeleton className='h-5 w-20' />
          <Skeleton className='mt-1 h-10 w-24' />
          <Skeleton className='mt-1 h-5 w-72' />
        </div>
        <div className='flex gap-2 px-5 pt-4'>
          <Skeleton className='h-10 w-40 rounded-full' />
          <Skeleton className='h-10 w-60 rounded-control' />
        </div>
        <div className='px-5 pt-5'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='my-3 h-24 w-full rounded-control' />
          ))}
        </div>
      </div>
    </>
  );
}
