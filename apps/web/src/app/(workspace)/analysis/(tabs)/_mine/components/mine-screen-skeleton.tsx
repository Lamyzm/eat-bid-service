/**
 * @module 책임: 내 지역 탭을 처음 여는 동안 실제 화면과 같은 자리(머리 줄·지역 레일·판 두 덩이)를 같은 판 꼴로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { AnalysisHead } from '@/app/(workspace)/analysis/(tabs)/_components/analysis-head';
import './mine-screen.css';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7];

export function MineScreenSkeleton() {
  return (
    <>
      <AnalysisHead current='mine' />
      <div className='mine-frame' aria-hidden>
        <div className='mine-board'>
          <div className='mine-rail grid gap-1 rounded-panel bg-card p-4'>
            {ROWS.map((index) => (
              <Skeleton key={index} className='h-11 w-full' />
            ))}
          </div>
          <div className='mine-a grid gap-4 rounded-panel bg-card p-5'>
            <Skeleton className='h-6 w-48' />
            <Skeleton className='h-10 w-40' />
            <Skeleton className='h-16 w-full' />
            <Skeleton className='h-72 w-full' />
          </div>
          <div className='mine-b grid gap-2 rounded-panel bg-card p-5'>
            {ROWS.slice(0, 5).map((index) => (
              <Skeleton key={index} className='h-11 w-full' />
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
