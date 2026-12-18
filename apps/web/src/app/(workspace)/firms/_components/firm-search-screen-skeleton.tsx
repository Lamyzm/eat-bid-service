/** @module 책임: 업체 찾기를 처음 여는 동안 실제 화면과 같은 판·같은 자리(제목·찾기 칸·답 상자·조건 칩·표)를 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmsFrame } from './firms-frame';
import { SearchBoard } from './search-board';

export function FirmSearchScreenSkeleton() {
  return (
    <div role='status' aria-label='업체를 찾는 중' className='contents'>
      <FirmsFrame width='flow' slot='firm-search-screen' heading={null}>
        <SearchBoard form={<Skeleton className='h-10 w-full max-w-xl rounded-control' />}>
          <div aria-hidden className='grid gap-4'>
            <Skeleton className='h-28 w-full rounded-summary' />
            <Skeleton className='h-7 w-28 rounded-chip' />
            <Skeleton className='h-96 w-full rounded-control' />
          </div>
        </SearchBoard>
      </FirmsFrame>
    </div>
  );
}
