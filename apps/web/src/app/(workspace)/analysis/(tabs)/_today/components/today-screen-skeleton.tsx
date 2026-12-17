/**
 * @module 책임: 오늘 수집 탭을 처음 여는 동안 실제 화면과 같은 자리(머리 줄·머리 띠·두 칸·시도 판·회차 띠)를 같은 판 꼴로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { AnalysisHead } from '@/app/(workspace)/analysis/(tabs)/_components/analysis-head';
import './today-screen.css';

const ROWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function TodayScreenSkeleton() {
  return (
    <>
      <AnalysisHead current='today' />
      <div className='today-frame' aria-hidden>
        <div className='today-board'>
          <div className='today-head rounded-panel bg-card px-5 py-4'>
            <Skeleton className='h-20 w-72' />
          </div>
          {['today-notices', 'today-results'].map((area) => (
            <div key={area} className={`${area} grid gap-1 rounded-panel bg-card p-4`}>
              {ROWS.map((index) => (
                <Skeleton key={index} className='h-12 w-full' />
              ))}
            </div>
          ))}
          <div className='today-map rounded-panel bg-card p-5'>
            <Skeleton className='h-96 w-full min-w-72' />
          </div>
          <div className='today-band rounded-panel bg-card p-5'>
            <Skeleton className='h-24 w-full' />
          </div>
        </div>
      </div>
    </>
  );
}
