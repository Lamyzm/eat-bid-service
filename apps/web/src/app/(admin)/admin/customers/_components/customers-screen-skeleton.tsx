/** @module 책임: 고객 목록을 불러오는 동안 같은 틀(제목·상태 띠·찾기 칸·표)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function CustomersScreenSkeleton() {
  return (
    <PageFrame
      width='panels'
      labelledBy='customers-title-loading'
      slot='admin-customers'
      className='gap-5 pt-6 lg:pt-6'
    >
      <PageHeader id='customers-title-loading' title='고객' />
      <Skeleton className='h-18.5 w-full rounded-summary' />
      <div className='flex flex-col gap-3'>
        <Skeleton className='h-11 w-full rounded-control sm:w-90' />
        <div className='grid gap-3 rounded-panel bg-panel px-4 py-3'>
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className='h-14 w-full' />
          ))}
        </div>
      </div>
    </PageFrame>
  );
}
