/**
 * @module 책임: 오늘 마감 시각 막대(묶음마다 건수 높이의 막대 링크)를 그리고, 누른 막대 하나만 강조한다. 누르면 그 마감 묶음으로 간다.
 *
 * 막대는 기본 `line-2`이고 고른 묶음만 brand다(시안 고침) — 모든 막대를 brand로 두면 eatbid 값의 파랑이 묻힌다.
 * 막대 하나의 폭은 6rem에서 멈춘다. 묶음이 둘·셋뿐일 때 넓은 창에서 막대가 판 양끝으로 흩어지지 않고 건수 옆에 모인다(#971).
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';

import type { DueBarView } from '../utils/present-today-due';

/** 막대가 차지하는 가장 큰 높이(px)다. 글 줄을 뺀 자리다. */
const BAR_MAX = 44;

export function DueBars({ bars }: { readonly bars: readonly DueBarView[] }) {
  const [current, setCurrent] = useState<string | null>(null);
  if (bars.length === 0) return null;
  return (
    <nav aria-label='마감 시각으로 가기' className='flex h-16 items-end gap-1.5 overflow-hidden'>
      {bars.map((bar) => {
        const chosen = bar.anchor === current;
        return (
          <a
            key={bar.anchor}
            href={`#${bar.anchor}`}
            aria-label={bar.label}
            aria-current={chosen ? 'location' : undefined}
            onClick={() => setCurrent(bar.anchor)}
            className='group flex h-full max-w-24 min-w-0 flex-1 flex-col items-center justify-end gap-1.5 rounded-md sm:min-w-10'
          >
            <i
              aria-hidden='true'
              className={cn(
                'block w-full max-w-10 rounded-t-sm',
                chosen ? 'bg-brand' : 'bg-line-2 group-hover:bg-ink-2'
              )}
              style={{ height: `${Math.max(3, Math.round(bar.ratio * BAR_MAX))}px` }}
            />
            <span
              aria-hidden='true'
              className='text-center text-table leading-none font-medium whitespace-nowrap text-ink-3'
            >
              {bar.time}
              <b className='ml-1 font-semibold text-ink-1 max-sm:mt-1 max-sm:ml-0 max-sm:block'>
                {bar.countText}
              </b>
            </span>
          </a>
        );
      })}
    </nav>
  );
}
