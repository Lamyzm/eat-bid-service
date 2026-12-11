/** @module 책임: 검색 화면을 처음 여는 동안 실제 화면과 같은 자리(탭 줄·결과 표)를 같은 순서로 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

import { SearchFrame } from './search-frame';

const ROWS = [0, 1, 2, 3, 4, 5];

export function SearchScreenSkeleton() {
  return (
    <SearchFrame title={<Skeleton className='h-8 w-56' />}>
      <Skeleton aria-hidden className='h-11 w-80' />
      <div aria-hidden className='grid gap-1 rounded-panel bg-card px-6 py-4'>
        {ROWS.map((index) => (
          <Skeleton key={index} className='my-2 h-8 w-full' />
        ))}
      </div>
    </SearchFrame>
  );
}
