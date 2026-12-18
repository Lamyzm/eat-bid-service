/**
 * @module 책임: 학교 상세를 처음 여는 동안 실제 화면과 같은 틀·같은 자리(머리·큰 열 판 셋·표·오른쪽 열)를 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { SchoolFrame, SchoolTitle } from './school-frame';
import './school-screen.css';

export function SchoolScreenSkeleton() {
  return (
    <div role='status' aria-label='학교 정보를 불러오는 중' className='contents'>
      <SchoolFrame
        heading={
          <div className='grid gap-2'>
            <div className='flex items-center gap-1'>
              <span aria-hidden className='-ml-1.5 size-7 shrink-0 md:hidden' />
              <SchoolTitle>
                <Skeleton className='h-6 w-48' />
              </SchoolTitle>
            </div>
            <Skeleton className='h-5 w-32' />
          </div>
        }
      >
        <div aria-hidden className='school-frame'>
          <div className='school-board'>
            <div className='school-main'>
              <Skeleton className='h-36 w-full rounded-panel' />
              <Skeleton className='h-[540px] w-full rounded-panel' />
              <Skeleton className='h-[420px] w-full rounded-panel' />
            </div>
            <div className='school-table'>
              <Skeleton className='h-96 w-full rounded-panel' />
            </div>
            <div className='school-rail'>
              <Skeleton className='h-80 w-full rounded-panel' />
              <Skeleton className='h-80 w-full rounded-panel' />
            </div>
          </div>
        </div>
      </SchoolFrame>
    </div>
  );
}
