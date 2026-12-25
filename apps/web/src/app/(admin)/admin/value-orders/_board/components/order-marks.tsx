/** @module 책임: 받은 순서 셋(첫 번째·두 번째·세 번째부터)의 색 표지와 범례, 순서마다의 건수 막대를 그린다. */
import type { OperatorValueOrderCounts } from '@/api/operator';
import { cn } from '@/shared/lib/cn';

import { orderCountsText, orderTone, type OrderTone } from '../utils/present-value-orders';

export const ORDER_FILL: Readonly<Record<OrderTone, string>> = {
  first: 'bg-order-first text-order-first-ink',
  second: 'bg-order-second text-order-second-ink',
  later: 'bg-order-later text-order-later-ink'
};

const LEGEND = [
  { tone: 'first', text: '첫 번째' },
  { tone: 'second', text: '두 번째' },
  { tone: 'later', text: '세 번째부터' }
] as const;

function Dot({ tone }: { readonly tone: OrderTone }) {
  return <span aria-hidden className={cn('size-2.5 shrink-0 rounded-[3px]', ORDER_FILL[tone])} />;
}

export function OrderDot({ sequence }: { readonly sequence: number }) {
  return <Dot tone={orderTone(sequence)} />;
}

export function OrderLegend() {
  return (
    <ul className='flex list-none flex-wrap gap-x-3.5 text-label text-ink-2'>
      {LEGEND.map(({ tone, text }) => (
        <li key={tone} className='inline-flex items-center gap-1.5'>
          <Dot tone={tone} />
          {text}
        </li>
      ))}
    </ul>
  );
}

/** 칸의 폭이 건수의 비율이다. 0건인 순서는 칸을 만들지 않는다. */
export function OrderBar({ counts }: { readonly counts: OperatorValueOrderCounts }) {
  const parts = [
    { tone: 'first', count: counts.first },
    { tone: 'second', count: counts.second },
    { tone: 'later', count: counts.thirdOrLater }
  ] as const;
  return (
    <div
      role='img'
      aria-label={orderCountsText(counts)}
      className='flex h-5.5 w-full max-w-75 min-w-20 gap-0.5 overflow-hidden rounded-chip'
    >
      {parts.map(({ tone, count }) =>
        count === 0 ? null : (
          <span
            key={tone}
            aria-hidden
            className={cn(
              'grid min-w-5 place-items-center text-table font-bold tabular-nums',
              ORDER_FILL[tone]
            )}
            style={{ flexGrow: count, flexBasis: 0 }}
          >
            {count}
          </span>
        )
      )}
    </div>
  );
}
