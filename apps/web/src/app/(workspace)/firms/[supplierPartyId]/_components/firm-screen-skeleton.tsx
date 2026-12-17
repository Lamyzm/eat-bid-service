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
          <FirmsTitle>
            <Skeleton className='h-8 w-56' />
          </FirmsTitle>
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
