/**
 * @module 책임: 다시 계산한 성적의 기간 고르기(#1041) — 지난 1년·2년·3년 단추와 직접 고르기 열기 — 를 그린다. 고른 값은 주소에 실리고
 * 서버 화면이 다시 그린다.
 */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';

import type { CheckRangeView } from '../utils/check-range';
import { CheckCustomRange } from './check-custom-range';

export function CheckRangePicker({ range }: { readonly range: CheckRangeView }) {
  return (
    <div className='flex flex-wrap items-start gap-x-4 gap-y-3'>
      <nav
        aria-label='다시 계산한 성적 기간'
        className='flex flex-wrap gap-1 rounded-control bg-press p-1'
      >
        {range.options.map((option) => (
          <Link
            key={option.label}
            href={option.href}
            scroll={false}
            aria-current={option.selected ? 'page' : undefined}
            className={cn(
              'pressable inline-flex h-9 items-center rounded-chip px-3.5 text-label font-bold',
              option.selected ? 'bg-card text-ink-1 shadow-panel' : 'text-ink-2 hover:text-ink-1'
            )}
          >
            {option.label}
          </Link>
        ))}
      </nav>
      <details open={range.custom} className='group'>
        <summary
          className={cn(
            'pressable inline-flex h-9 cursor-pointer items-center rounded-chip px-3.5 text-label font-bold',
            range.custom ? 'bg-foreground text-card' : 'text-ink-2 hover:text-ink-1'
          )}
        >
          직접 고르기
        </summary>
        {/* 기간 단추로 주소가 바뀌어도 고르개가 새 범위를 보이게 범위마다 다시 그린다. */}
        <CheckCustomRange key={`${range.range.from}-${range.range.to}`} range={range} />
      </details>
    </div>
  );
}
