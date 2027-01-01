/** @module 책임: 목록 제목 옆의 `조건` 판을 그린다. 학교·지역 이름 찾기와, 칸이 따로 없는 거름(오늘 올라온, 재공고, 하한율, 참가제한지역 모름)을 켜고 끈다. */
'use client';

import type { ReactNode } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';
import { Toggle } from '@/shared/ui/toggle';

import type { NoticeSearch } from '@/entities/open-notice/utils/notice-search';
import type { FilterChip } from '../utils/present-chips';
import { HeldCount } from './held-count';

export function MoreConditions({
  searchBox,
  options,
  onChange
}: {
  readonly searchBox: ReactNode;
  readonly options: readonly FilterChip[];
  readonly onChange: (patch: Partial<NoticeSearch>) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger
        appearance='bare'
        render={<Button variant='chip' className='h-8 rounded-chip px-2.5 max-lg:h-11' />}
      >
        조건
      </PopoverTrigger>
      {/* 이름을 적으면 뜨는 줄이 판 밖으로 나갈 수 있어 자르지 않는다. */}
      <PopoverContent
        variant='kit'
        data-slot='more-conditions'
        className='w-80 max-w-[calc(100vw-2rem)] overflow-visible p-3'
      >
        <PopoverTitle className='sr-only'>조건</PopoverTitle>
        {searchBox}
        <div role='group' aria-label='거름' className='mt-3 flex flex-wrap gap-1.5'>
          {options.map(({ key, label, count, most, on, patch }) => (
            <Toggle
              key={key}
              data-option={key}
              className='h-9 cursor-pointer gap-1 rounded-control bg-press px-2.5 text-label font-semibold text-ink-1 hover:bg-line hover:text-ink-1 aria-pressed:bg-brand-weak aria-pressed:text-brand-strong aria-pressed:hover:bg-brand-weak-2 max-lg:h-11'
              pressed={on}
              // 0건인 거름은 눌러도 빈 목록이다. 이미 걸려 있으면 풀 수 있어야 한다.
              disabled={count === 0 && !on}
              onPressedChange={() => onChange(patch)}
            >
              {label}{' '}
              <HeldCount
                count={groupDigits(count)}
                most={groupDigits(Math.max(most, count))}
                className='font-medium text-ink-3 tabular-nums'
              />
            </Toggle>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
