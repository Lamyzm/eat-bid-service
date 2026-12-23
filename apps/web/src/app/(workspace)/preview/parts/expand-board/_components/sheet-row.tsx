/** @module 책임: 자료 판의 두 줄짜리 한 줄(이름과 값, 아래에 보조 글)을 그린다. 펼친 칸들이 같은 줄 높이와 글자 크기를 쓰게 한다. */
import type { ReactNode } from 'react';

export function SheetRow({
  name,
  value,
  detail
}: {
  readonly name: string;
  readonly value: ReactNode;
  readonly detail: ReactNode;
}) {
  return (
    <li className='grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-0.5 border-b border-line-soft px-2.5 py-3 last:border-0'>
      <strong className='truncate text-control font-bold'>{name}</strong>
      <span className='text-control font-bold tabular-nums'>{value}</span>
      <span className='col-span-2 flex flex-wrap gap-x-3 text-label text-ink-2 tabular-nums'>
        {detail}
      </span>
    </li>
  );
}
