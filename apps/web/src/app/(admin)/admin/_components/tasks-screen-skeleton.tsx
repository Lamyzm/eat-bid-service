/** @module 책임: 할 일을 불러오는 동안 같은 틀(제목·기준 시각·요약 네 칸·묶음 판)의 자리를 잡는 뼈대를 그린다. */
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

export function TasksScreenSkeleton() {
  return (
    <PageFrame
      width='panels'
      labelledBy='tasks-title-loading'
      slot='admin-tasks'
      className='gap-4 pt-5'
    >
      <PageHeader
        id='tasks-title-loading'
        title='할 일'
        aside={<Skeleton className='h-5 w-48' />}
      />
      <div className='grid grid-cols-2 gap-3 lg:grid-cols-4'>
        {Array.from({ length: 4 }, (_, cell) => (
          <Skeleton key={cell} className='h-20 rounded-panel' />
        ))}
      </div>
      <div className='grid gap-2 rounded-panel border border-line bg-panel p-4'>
        {Array.from({ length: 2 }, (_, group) => (
          <div key={group} className='grid gap-2'>
            <Skeleton className='h-5 w-32' />
            {Array.from({ length: 3 }, (_, row) => (
              <Skeleton key={row} className='h-12 w-full' />
            ))}
          </div>
        ))}
      </div>
    </PageFrame>
  );
}
