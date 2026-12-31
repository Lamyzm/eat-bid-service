/** @module 책임: 단추 안의 두 줄 글을 그린다. 첫 줄은 할 일, 둘째 줄은 누르면 될 결과나 지난번 값이다. */
import { cn } from '@/shared/lib/cn';

export function TwoLines({
  first,
  second,
  onBrand = false
}: {
  readonly first: string;
  readonly second: string;
  /** 파란 단추 위에서는 둘째 줄도 단추 글 색을 따른다. */
  readonly onBrand?: boolean;
}) {
  return (
    <span className='grid justify-items-center leading-tight'>
      <span>{first}</span>
      <span className={cn('text-table font-medium tabular-nums', !onBrand && 'text-ink-2')}>
        {second}
      </span>
    </span>
  );
}
