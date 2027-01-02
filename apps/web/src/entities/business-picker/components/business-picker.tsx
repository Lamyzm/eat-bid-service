/**
 * @module 책임: 사업장 고르기 칸(40·선 1px·반경 8)이나 칸의 제목으로 선 사업장 이름과, 떠 있는 라디오 목록의 열림·고름을 맡는다.
 */
'use client';

import { type ReactNode, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

import type { BusinessOptionView } from '../utils/business-options';

const TRIGGER = {
  field:
    'h-row w-full justify-between rounded-row border border-line bg-panel px-3 text-label font-semibold text-ink-1 hover:bg-press focus-visible:outline-brand [&>svg]:text-ink-3',
  title:
    '-ml-2 h-11 max-w-full rounded-control px-2 text-2xl font-extrabold tracking-tight text-current hover:bg-(--eb-tile-blue-hover) focus-visible:outline-current [&>svg]:size-5'
};
/** 제목으로 서는 자리는 휴대폰이다. 줄도 손가락으로 누를 높이로 세운다. */
const ROW = { field: 'h-row', title: 'h-11' };
const PANEL = {
  field: 'max-h-[min(320px,var(--available-height))] w-(--anchor-width)',
  title: 'max-h-[min(31rem,var(--available-height))] w-64 max-w-[calc(100vw-2rem)]'
};

interface BusinessPickerProps {
  /** `title`은 색 칸의 제목처럼 크게 선다. 글자색은 칸을 따른다. */
  readonly look?: 'field' | 'title';
  readonly options: readonly BusinessOptionView[];
  readonly value: string;
  readonly onChange: (businessId: string) => void;
  /**
   * 줄 오른쪽 자리(값·`전국 값` 표지)다. entity끼리 부르지 않으므로(09 §9.1 규칙 10) 값 칸 entity가 그린 것을 화면이 채운다.
   * 고른 사업장의 것은 고르기 칸에도 붙는다. 고르기 칸은 단추이고 줄은 라디오라, 여기에는 초점을 받지 않는 표시(글·표지)만 넣는다 —
   * 단추·링크·팁 trigger를 넣으면 단추 안에 단추가 생긴다.
   */
  readonly trailing?: (businessId: string) => ReactNode;
}

// 사업장은 10곳 안팎이라 입력 거름을 두지 않는다.
export function BusinessPicker({
  look = 'field',
  options,
  value,
  onChange,
  trailing
}: BusinessPickerProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((business) => business.businessId === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='bare'
        className={cn(
          'flex cursor-pointer items-center gap-2 outline-none focus-visible:outline-2 focus-visible:outline-offset-2',
          TRIGGER[look]
        )}
      >
        <span className='flex min-w-0 items-center gap-2'>
          {selected === undefined ? null : <span className='sr-only'>사업장 </span>}
          <span className='truncate'>{selected?.name ?? '사업장 선택'}</span>
          {selected === undefined ? null : trailing?.(selected.businessId)}
        </span>
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        // 사업장 목록은 부품판 `.plist`대로 최대 320에서 스크롤한다(조건 판 420보다 짧다 — 고르기 칸 바로 아래에 붙는 목록이라).
        className={cn('p-1.5', PANEL[look])}
      >
        <RadioGroup
          aria-label='사업장'
          className='gap-0'
          value={value}
          // 라디오는 방향키로 옮기면 곧바로 고른다. 그때 닫으면 키보드로는 바로 옆 줄까지만 갈 수 있어, 값은 바로 알리되 목록은
          // 누름(클릭·Space)이나 Enter로만 닫는다.
          onValueChange={(next) => onChange(String(next))}
        >
          {options.map((business) => (
            <RadioGroupChip
              key={business.businessId}
              value={business.businessId}
              onClick={() => setOpen(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') setOpen(false);
              }}
              className={cn(
                ROW[look],
                'w-full justify-between rounded-row bg-transparent px-2.5 text-table font-semibold text-ink-1 hover:bg-press focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand data-checked:bg-press data-checked:font-semibold data-checked:text-ink-1'
              )}
            >
              <span className='truncate'>{business.name}</span>
              {trailing?.(business.businessId)}
            </RadioGroupChip>
          ))}
        </RadioGroup>
      </PopoverContent>
    </Popover>
  );
}
