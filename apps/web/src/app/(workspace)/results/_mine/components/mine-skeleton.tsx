/**
 * @module 책임: 결과 `내 공고`를 처음 여는 동안 실제 판과 같은 자리(답 상자·띠·조건 줄·줄)를 잡는다. 답 상자 높이를 실제와 같게 두어
 * 장부가 들어와도 아래 칸이 밀리지 않게 한다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function MineScreenSkeleton() {
  return (
    <div aria-hidden className='rounded-panel bg-panel px-3 pt-3 pb-2 shadow-panel max-sm:px-1'>
      <div className='mx-2 mt-1 h-52 rounded-summary bg-surface' />
      <div className='flex items-center gap-3 p-2 pt-3'>
        <Skeleton className='h-chip w-72 rounded-chip' />
        <Skeleton className='h-chip w-28 rounded-chip' />
      </div>
      <div className='mt-2 grid'>
        {ROWS.map((index) => (
          <Skeleton key={index} className='my-2 h-6 w-full' />
        ))}
      </div>
    </div>
  );
}
