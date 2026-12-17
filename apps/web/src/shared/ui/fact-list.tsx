/** @module 책임: 머리 띠·사실 상자의 이름–값 쌍을 정의 목록(`dl`)으로 그리고 폭에 따라 쌍을 줄 바꿈한다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

export interface FactItem {
  readonly term: string;
  readonly detail: ReactNode;
}

// 쌍마다 `div`로 묶는다 — `dl` 안 `div` 묶음은 HTML이 허용하는 꼴이고, 묶어야 폭이 좁을 때 이름과 값이 서로 다른 줄로 갈라지지 않는다.
export function FactList({
  items,
  className
}: {
  readonly items: readonly FactItem[];
  readonly className?: string;
}) {
  return (
    <dl className={cn('flex flex-wrap gap-x-6 gap-y-1 text-table', className)}>
      {items.map((item) => (
        <div key={item.term} className='flex min-w-0 items-baseline gap-2'>
          <dt className='shrink-0 text-ink-3'>{item.term}</dt>
          <dd className='min-w-0 font-medium text-ink-1'>{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}
