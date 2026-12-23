/** @module 책임: 자료 판의 공고 줄을 읽는 동안의 뼈대다. 결과 줄과 같은 높이라 다 읽은 뒤 줄이 뛰지 않는다. */
import { Skeleton } from '@/shared/ui/skeleton';

export function SheetRowsSkeleton() {
  return (
    <div aria-busy='true' className='px-2.5'>
      {[0, 1, 2, 3, 4].map((row) => (
        <div key={row} className='grid gap-1.5 border-b border-line py-2.75 last:border-0'>
          <Skeleton className='h-6 w-2/5' />
          <Skeleton className='h-5 w-3/5' />
          <Skeleton className='h-6.5 w-full' />
        </div>
      ))}
    </div>
  );
}
