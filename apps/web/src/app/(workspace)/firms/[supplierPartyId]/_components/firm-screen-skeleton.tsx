/** @module 책임: 업체 상세를 처음 여는 동안 실제 화면과 같은 틀·같은 자리(머리·큰 열 판 넷·오른쪽 열)를 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmsFrame, FirmsTitle } from '@/app/(workspace)/firms/_components/firms-frame';
import './firm-screen.css';

export function FirmScreenSkeleton() {
  return (
    <div role='status' aria-label='업체 정보를 불러오는 중' className='contents'>
      <FirmsFrame
        width='panels'
        slot='firm-screen'
        heading={
          // 꺾쇠 자리를 먼저 잡아 다 읽힌 뒤 제목이 옆으로 밀리지 않게 한다.
          <div className='flex items-center gap-1'>
            <span aria-hidden className='-ml-1.5 size-7 shrink-0 md:hidden' />
            <FirmsTitle>
              <Skeleton className='h-6 w-48' />
            </FirmsTitle>
          </div>
        }
      >
        <div aria-hidden className='firm-frame'>
          <div className='firm-board'>
            <div className='firm-main'>
              <Skeleton className='h-72 w-full rounded-panel' />
              <Skeleton className='h-64 w-full rounded-panel' />
              <Skeleton className='h-80 w-full rounded-panel' />
              <Skeleton className='h-96 w-full rounded-panel' />
            </div>
            <div className='firm-rail'>
              <Skeleton className='h-80 w-full rounded-panel' />
              <Skeleton className='h-72 w-full rounded-panel' />
            </div>
          </div>
        </div>
      </FirmsFrame>
    </div>
  );
}
