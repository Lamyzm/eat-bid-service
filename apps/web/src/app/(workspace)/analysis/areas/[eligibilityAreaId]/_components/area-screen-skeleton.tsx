/**
 * @module 책임: 지역 상세를 처음 여는 동안 실제 화면과 같은 자리(머리·그림 칸·오른쪽 칸·표 칸)를 같은 판 꼴로 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import './area-screen.css';

const ROWS = [0, 1, 2, 3, 4, 5];

export function AreaScreenSkeleton() {
  return (
    <div className='area-frame grid gap-4' aria-hidden>
      <div className='grid gap-2 px-1'>
        <Skeleton className='h-4 w-56' />
        <Skeleton className='h-6 w-64' />
        <Skeleton className='h-4 w-80' />
      </div>
      <div className='area-board'>
        <div className='area-chart grid gap-4'>
          <Skeleton className='h-24 w-full rounded-panel' />
          <div className='grid gap-4 rounded-panel bg-card p-5'>
            <Skeleton className='h-10 w-40' />
            <Skeleton className='h-80 w-full' />
          </div>
        </div>
        <div className='area-rail grid gap-2 rounded-panel bg-card p-4'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='h-11 w-full' />
          ))}
        </div>
        <div className='area-tables grid gap-2 rounded-panel bg-card p-5'>
          {ROWS.map((index) => (
            <Skeleton key={index} className='h-9 w-full' />
          ))}
        </div>
      </div>
    </div>
  );
}
