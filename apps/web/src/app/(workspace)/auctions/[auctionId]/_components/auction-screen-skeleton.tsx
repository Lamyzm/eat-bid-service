/**
 * @module 책임: 공고 상세를 처음 여는 동안 실제 화면과 같은 틀·같은 자리(머리·큰 판·표·오른쪽 칸)를 잡는다.
 */
import { Skeleton } from '@/shared/ui/skeleton';

import { AuctionFrame, AuctionTitle, WORK_BACK } from './auction-frame';

export function AuctionScreenSkeleton() {
  return (
    <div role='status' aria-label='공고 정보를 불러오는 중' className='contents'>
      <AuctionFrame
        back={WORK_BACK}
        heading={
          <div className='grid gap-2'>
            <AuctionTitle>
              <Skeleton className='h-8 w-56' />
            </AuctionTitle>
            <Skeleton className='h-6 w-72' />
          </div>
        }
      >
        <div aria-hidden className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]'>
          <div className='grid content-start gap-4'>
            <Skeleton className='h-[480px] w-full rounded-panel' />
            <Skeleton className='h-72 w-full rounded-panel' />
          </div>
          <Skeleton className='h-64 w-full rounded-panel' />
        </div>
      </AuctionFrame>
    </div>
  );
}
