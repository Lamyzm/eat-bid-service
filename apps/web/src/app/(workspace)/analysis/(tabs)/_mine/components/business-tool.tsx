/**
 * @module 책임: 내 지역 탭 도구 줄의 사업장 고르기(전체 또는 한 곳)를 그리고, 고른 사업장을 주소에 실어 목록·판을 그 사업장으로 다시 읽게 한다.
 */
'use client';

import { useQueryStates } from 'nuqs';
import { useState, useTransition } from 'react';

import { analysisSearchParsers } from '@/shared/lib/analysis-search';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

const ALL = 'all';

// 공용 사업장 고르기(`business-picker`)를 쓰지 않는 까닭: 그것은 값 받는 곳 하나를 고르는 칸이라 `사업장 전체`가 없다. 여기서는 목록을
// 거르는 도구라 전체가 기본이고, 값 받는 곳·안 받는 곳을 가르지 않는다(어느 사업장이든 지역은 있다).
export function BusinessTool({
  businesses,
  current
}: {
  readonly businesses: readonly { readonly businessId: string; readonly name: string }[];
  readonly current: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [, startTransition] = useTransition();
  const [, setSearch] = useQueryStates(
    { biz: analysisSearchParsers.biz, r: analysisSearchParsers.r },
    { shallow: false, history: 'replace', startTransition }
  );
  const all = `사업장 전체 ${formatCount(businesses.length, '곳')}`;
  const label = businesses.find((business) => business.businessId === current)?.name ?? all;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger appearance='bare' render={<Button variant='chip' className='max-w-60' />}>
        <span className='truncate'>{label}</span>
      </PopoverTrigger>
      <PopoverContent variant='kit' align='end' className='w-60 p-1.5'>
        <RadioGroup
          aria-label='사업장'
          className='gap-0'
          value={current ?? ALL}
          onValueChange={(next) => {
            const value = String(next);
            // 사업장을 바꾸면 고른 지역은 그 사업장 목록에 없을 수 있어 비운다 — 화면이 그 사업장의 첫 지역을 고른다.
            void setSearch({ biz: value === ALL ? null : value, r: null });
          }}
        >
          {[{ businessId: ALL, name: all }, ...businesses].map((business) => (
            <RadioGroupChip
              key={business.businessId}
              value={business.businessId}
              onClick={() => setOpen(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') setOpen(false);
              }}
              className='h-row w-full justify-start rounded-row bg-transparent px-2.5 text-table font-semibold text-ink-1 hover:bg-press focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand data-checked:bg-press'
            >
              <span className='truncate'>{business.name}</span>
            </RadioGroupChip>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
}
