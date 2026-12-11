/** @module 책임: 할 일을 불러오는 동안 같은 틀(제목·기준 시각·묶음 표)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function TasksScreenSkeleton() {
  return (
    <PageFrame
      width='wide'
      labelledBy='tasks-title-loading'
      slot='admin-tasks'
      className='gap-6 pt-5'
    >
      <PageHeader
        id='tasks-title-loading'
        title='할 일'
        aside={<Skeleton className='h-5 w-24' />}
      />
      {Array.from({ length: 2 }, (_, group) => (
        <div key={group} className='grid gap-2'>
          <Skeleton className='h-5 w-32' />
          <div className='grid gap-px rounded-panel border border-line bg-panel p-3'>
            {Array.from({ length: 4 }, (_, row) => (
              <Skeleton key={row} className='h-11 w-full' />
            ))}
          </div>
        </div>
      ))}
    </PageFrame>
  );
}
