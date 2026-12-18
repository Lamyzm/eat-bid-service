/**
 * @module 책임: 결과 `내 공고` 줄의 사실 칸(하한선·낙찰 업체·참여·기초금액·하한율·그때 보인 eatbid 값)을 켜고 끄는 `열 고르기` 판을 그린다
 * (시안 R3 `.cpop`). 고른 칸은 이 탭을 연 동안만 남는다.
 */
'use client';

import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

export const LEDGER_COLUMNS = [
  ['floor', '하한선'],
  ['winner', '낙찰 업체'],
  ['bidders', '참여'],
  ['base', '기초금액·하한율'],
  ['then', '그때 보인 eatbid 값']
] as const;

export type LedgerColumn = (typeof LEDGER_COLUMNS)[number][0];

export function ColumnPicker({
  hidden,
  onChange
}: {
  readonly hidden: ReadonlySet<LedgerColumn>;
  readonly onChange: (hidden: ReadonlySet<LedgerColumn>) => void;
}) {
  return (
    <Popover>
      <PopoverTrigger
        appearance='plain'
        render={<Button variant='ghost' size='sm' className='font-medium text-ink-2' />}
      >
        열 고르기
      </PopoverTrigger>
      <PopoverContent variant='kit' align='end' aria-label='열 고르기' className='w-60 p-2'>
        {LEDGER_COLUMNS.map(([column, label]) => (
          <label
            key={column}
            className='flex h-10 cursor-pointer items-center gap-2.5 rounded-row px-2.5 text-label text-ink-1 hover:bg-press'
          >
            <Checkbox
              checked={!hidden.has(column)}
              onCheckedChange={(checked) => {
                const next = new Set(hidden);
                if (checked) next.delete(column);
                else next.add(column);
                onChange(next);
              }}
            />
            {label}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}
