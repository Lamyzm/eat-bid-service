/** @module 책임: 요약 상자(회색 면·반경 16)의 칸들을 폭에 맞춰 나란히 놓고 칸 사이에 세로 선을 그린다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

export interface StatItem {
  readonly term: string;
  readonly detail: ReactNode;
}

// 칸은 최소 140에서 auto-fit으로 줄 바꿈한다(부품판 `.sum`). 칸 사이 선은 위아래 16을 띄운 1px이라 테두리가 아니라 의사 요소다.
export function StatStrip({
  items,
  className
}: {
  readonly items: readonly StatItem[];
  readonly className?: string;
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] rounded-summary bg-surface',
        className
      )}
    >
      {items.map((item) => (
        <div
          key={item.term}
          className='relative px-4 py-3 not-first:before:absolute not-first:before:inset-y-4 not-first:before:left-0 not-first:before:w-px not-first:before:bg-line'
        >
          <dt className='text-table font-medium text-ink-3'>{item.term}</dt>
          <dd className='text-label font-bold text-ink-1 tabular-nums'>{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}
