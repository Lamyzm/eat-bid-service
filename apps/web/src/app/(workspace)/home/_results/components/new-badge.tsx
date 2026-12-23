/** @module 책임: `새 결과 N건` 표지다. 글줄 높이 안에 들어가 나타나고 사라져도 아래가 움직이지 않는다. */
import { formatCount } from '@/shared/lib/number-format';

export function NewBadge({ count }: { readonly count?: number }) {
  return (
    <span className='-my-px ml-2 inline-block rounded-chip bg-brand-strong px-2 align-top text-table leading-5 font-bold tracking-normal text-panel tabular-nums'>
      새 결과{count === undefined ? null : ` ${formatCount(count)}`}
    </span>
  );
}
