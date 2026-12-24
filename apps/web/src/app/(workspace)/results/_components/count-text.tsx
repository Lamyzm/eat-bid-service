/** @module 책임: 펼친 칸의 글 속 건수를 그린다. 새 기간의 수를 받는 동안에는 같은 줄에 막대를 두어, 새 기간의 제목 옆에 앞 기간의 수가 서지 않게 한다. */
import { formatCount } from '@/shared/lib/number-format';
import { Skeleton } from '@/shared/ui/skeleton';

export function CountText({ count }: { readonly count: number | null }) {
  return count === null ? (
    <Skeleton className='inline-block h-[0.8em] w-14 align-baseline' />
  ) : (
    formatCount(count)
  );
}
