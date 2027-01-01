/** @module 책임: 고객 한 명 화면을 불러오는 동안 같은 틀(머리·띠·맡은 지역·사업장 칸·오른쪽 판)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function CustomerScreenSkeleton() {
  return (
    <PageFrame
      width='panels'
      labelledBy='customer-title-loading'
      slot='admin-customer'
      className='gap-5 pt-5 lg:pt-6'
    >
      <div className='grid gap-2'>
        <h1 id='customer-title-loading' className='sr-only'>
          고객
        </h1>
        <Skeleton className='h-5 w-14' />
        <Skeleton className='h-11.5 w-56' />
      </div>
      <Skeleton className='h-33.5 rounded-summary' />
      <Skeleton className='h-28 rounded-panel' />
      <div className='grid gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_26rem]'>
        <div className='grid min-w-0 content-start gap-3'>
          <Skeleton className='h-7 w-20' />
          <Skeleton className='h-24 rounded-panel' />
          <Skeleton className='mt-3 h-60 rounded-panel' />
        </div>
        <Skeleton className='h-120 rounded-summary' />
      </div>
    </PageFrame>
  );
}
