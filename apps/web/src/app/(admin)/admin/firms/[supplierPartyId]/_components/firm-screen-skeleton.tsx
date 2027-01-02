/** @module 책임: 업체 한 곳 화면을 불러오는 동안 다 읽은 화면과 같은 칸 나눔으로 자리를 잡는 뼈대를 그린다. */
import { PageFrame } from '@/shared/ui/page-frame';
import { Skeleton } from '@/shared/ui/skeleton';

import { FirmColumns } from './firm-columns';

const TITLE_ID = 'firm-title-loading';

export function FirmScreenSkeleton() {
  return (
    <PageFrame width='panels' labelledBy={TITLE_ID} slot='admin-firm' className='gap-4 pt-5'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-2'>
        <h1 id={TITLE_ID} className='sr-only'>
          업체
        </h1>
        <Skeleton className='h-12 w-25 rounded-control' />
        <div className='grid min-w-0 flex-1 basis-56 gap-1'>
          <Skeleton className='h-7 w-48 max-w-full' />
          <Skeleton className='h-10 w-44 max-w-full sm:h-5 sm:w-64' />
        </div>
        <Skeleton className='h-12 w-37 rounded-control' />
      </div>
      <FirmColumns
        tiles={
          <>
            <Skeleton className='rounded-[24px]' />
            <Skeleton className='rounded-[24px]' />
          </>
        }
        operations={
          <div className='@container/ops'>
            <div className='grid items-start gap-3 @xl/ops:grid-cols-2 @6xl/ops:grid-cols-3'>
              {/* 전화번호 판이다. 칸이 한 열, 두 열, 네 열로 서는 높이를 따라간다. */}
              <Skeleton className='h-129 rounded-panel @xl/ops:col-span-full @xl/ops:h-71 @6xl/ops:h-42' />
              <Skeleton className='h-48 rounded-panel' />
              <Skeleton className='h-96 rounded-panel' />
              <Skeleton className='hidden h-24 rounded-panel @6xl/ops:block' />
            </div>
          </div>
        }
        ledger={<Skeleton className='h-160 rounded-panel' />}
      />
    </PageFrame>
  );
}
