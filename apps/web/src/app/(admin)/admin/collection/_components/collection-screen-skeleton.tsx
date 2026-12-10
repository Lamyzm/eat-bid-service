/** @module 책임: 수집 관제 보드를 불러오는 동안 같은 틀(제목·요약 띠·모드 표·위반 목록)의 자리를 잡는 뼈대를 그린다(#576). */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function CollectionScreenSkeleton() {
  return (
    <PageFrame
      width='wide'
      labelledBy='collection-title-loading'
      slot='admin-collection'
      className='gap-5 pt-5'
    >
      <PageHeader
        id='collection-title-loading'
        title='수집'
        aside={<Skeleton className='h-5 w-20' />}
      />
      <Skeleton className='h-20 w-full rounded-panel' />
      <div className='grid gap-px rounded-panel border border-line bg-panel p-3'>
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className='h-12 w-full' />
        ))}
      </div>
      <div className='grid gap-px rounded-panel border border-line bg-panel p-3'>
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className='h-12 w-full' />
        ))}
      </div>
    </PageFrame>
  );
}
