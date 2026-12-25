/** @module 책임: 값 배정 표를 읽는 동안 표와 같은 판·줄 높이로 자리를 잡는다. */
import { Skeleton } from '@/shared/ui/skeleton';

export function RowsSkeleton({ rows }: { readonly rows: number }) {
  return (
    <div className='w-full rounded-panel border border-line bg-panel'>
      <div className='flex h-10 items-center px-3'>
        <Skeleton className='h-4 w-24' />
      </div>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className='flex h-14.5 items-center border-t border-line px-3'>
          <Skeleton className='h-5 w-full' />
        </div>
      ))}
    </div>
  );
}
