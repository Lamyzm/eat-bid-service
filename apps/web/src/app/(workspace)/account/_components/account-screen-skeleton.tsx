/** @module 책임: 내 계정 사업장 탭과 같은 판 자리를 가진 최초 route loading 표시를 제공한다. 틀·머리·탭 줄은 layout이 이미 그린다(#1065, #317). */
import { Skeleton } from '@/shared/ui/skeleton';

export function AccountScreenSkeleton() {
  return (
    <div className='account-board'>
      <div className='account-main grid gap-4'>
        <Skeleton className='h-64 w-full rounded-panel' />
        <Skeleton className='h-160 w-full rounded-panel' />
      </div>
      <Skeleton className='account-pass h-56 w-full rounded-panel' />
    </div>
  );
}
