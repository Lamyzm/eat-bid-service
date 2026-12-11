/** @module 책임: 고객 목록을 불러오는 동안 같은 틀(제목·칩 줄·표)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function CustomersScreenSkeleton() {
  return (
    <PageFrame
      width='wide'
      labelledBy='customers-title-loading'
      slot='admin-customers'
      className='gap-4 pt-5'
    >
      <PageHeader
        id='customers-title-loading'
        title='고객'
        aside={<Skeleton className='h-5 w-12' />}
      />
      <div className='flex gap-2'>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className='h-10 w-24 rounded-control' />
        ))}
      </div>
      <div className='grid gap-px rounded-panel border border-line bg-panel p-3'>
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className='h-12 w-full' />
        ))}
      </div>
    </PageFrame>
  );
}
