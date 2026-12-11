/** @module 책임: 업체 한 곳 화면을 불러오는 동안 같은 틀(머리·두 칸)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function FirmScreenSkeleton() {
  return (
    <PageFrame
      width='wide'
      labelledBy='firm-title-loading'
      slot='admin-firm'
      className='gap-4 pt-5'
    >
      <div className='grid gap-2'>
        <h1 id='firm-title-loading' className='sr-only'>
          업체
        </h1>
        <Skeleton className='h-8 w-56' />
        <Skeleton className='h-5 w-80' />
      </div>
      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]'>
        <Skeleton className='h-96 rounded-panel' />
        <div className='grid content-start gap-4'>
          <Skeleton className='h-32 rounded-panel' />
          <Skeleton className='h-48 rounded-panel' />
        </div>
      </div>
    </PageFrame>
  );
}
