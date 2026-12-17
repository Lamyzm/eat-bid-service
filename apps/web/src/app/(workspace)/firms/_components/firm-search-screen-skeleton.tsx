/** @module 책임: 업체 찾기를 처음 여는 동안 실제 화면과 같은 틀·같은 자리(제목·찾기 칸·답 상자·표)를 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmsFrame, FirmsTitle } from './firms-frame';

export function FirmSearchScreenSkeleton() {
  return (
    <div role='status' aria-label='업체를 찾는 중' className='contents'>
      <FirmsFrame
        width='flow'
        slot='firm-search-screen'
        heading={<FirmsTitle>업체 찾기</FirmsTitle>}
      >
        <div aria-hidden className='grid gap-4'>
          <Skeleton className='h-12 w-full max-w-xl rounded-control' />
          <Skeleton className='h-28 w-full rounded-summary' />
          <Skeleton className='h-96 w-full rounded-panel' />
        </div>
      </FirmsFrame>
    </div>
  );
}
