/** @module 책임: 공고 지도 첫 읽기 동안 실제 화면과 같은 틀·판 자리(소식 판 | 칸 지도 판)에 뼈대를 둔다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { FeedSkeletonRows } from '../_feed/components/award-feed';
import { NoticeMapFrame } from './notice-map-frame';

export function NoticeMapScreenSkeleton() {
  return (
    <NoticeMapFrame live>
      <div className='map-frame'>
        <div className='map-body' aria-busy>
          <section
            aria-label='내 지역 낙찰 소식'
            className='map-feed rounded-panel bg-panel shadow-panel'
          >
            <div className='box-content flex h-chip items-center px-4 pt-3 pb-1'>
              <Skeleton className='h-5 w-32' />
            </div>
            <FeedSkeletonRows />
          </section>
          <section aria-label='칸 지도' className='map-board rounded-panel bg-panel shadow-panel'>
            <div className='flex flex-col gap-3 p-4'>
              <Skeleton className='h-5 w-48' />
              <Skeleton className='aspect-video w-full' />
            </div>
            <div className='map-pane'>
              <Skeleton className='h-6 w-24' />
              <Skeleton className='h-10 w-20' />
              <Skeleton className='h-40 w-full' />
            </div>
          </section>
        </div>
      </div>
    </NoticeMapFrame>
  );
}
