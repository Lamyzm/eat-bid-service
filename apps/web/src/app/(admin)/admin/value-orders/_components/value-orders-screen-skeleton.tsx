/** @module 책임: 값 배정 화면을 불러오는 동안 제목·요약 띠·거르기·표의 자리를 잡는다. */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

import { RowsSkeleton } from './rows-skeleton';

const TITLE_ID = 'value-orders-title-loading';

export function ValueOrdersScreenSkeleton() {
  return (
    <PageFrame width='flow' labelledBy={TITLE_ID} slot='admin-value-orders' className='gap-5 pt-5'>
      <PageHeader id={TITLE_ID} title='값 배정' aside={<Skeleton className='h-5 w-40' />} />
      <Skeleton className='h-29 w-full rounded-summary max-lg:h-78' />
      <div className='grid gap-3'>
        <div className='flex flex-wrap items-center gap-2.5'>
          <Skeleton className='h-11 w-56 rounded-control' />
          <Skeleton className='h-10 w-28 rounded-control' />
        </div>
        <RowsSkeleton rows={8} />
      </div>
    </PageFrame>
  );
}
