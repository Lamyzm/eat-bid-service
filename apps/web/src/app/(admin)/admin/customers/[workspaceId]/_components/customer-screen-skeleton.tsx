/** @module 책임: 고객 한 명 화면을 불러오는 동안 같은 틀(머리·두 칸)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function CustomerScreenSkeleton() {
  return (
    <PageFrame
      width='wide'
      labelledBy='customer-title-loading'
      slot='admin-customer'
      className='gap-4 pt-5'
    >
      <div className='grid gap-2'>
        <h1 id='customer-title-loading' className='sr-only'>
          고객
        </h1>
        <Skeleton className='h-8 w-56' />
        <Skeleton className='h-5 w-96' />
      </div>
      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_25rem]'>
        <div className='grid min-w-0 grid-cols-1 content-start gap-4'>
          <Skeleton className='h-64 rounded-panel' />
          <Skeleton className='h-40 rounded-panel' />
        </div>
        <Skeleton className='h-48 rounded-panel' />
      </div>
    </PageFrame>
  );
}
