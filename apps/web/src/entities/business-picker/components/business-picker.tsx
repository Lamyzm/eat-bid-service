/**
 * @module 책임: 사업장 고르기 칸(40·선 1px·반경 8)과 떠 있는 목록의 열림·고름을 맡는다. 값 받는 곳은 라디오 줄, 값 안 받는 곳은 접은 목록이다.
 */
'use client';

import { type ReactNode, useState } from 'react';

import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

import type { BusinessOptionsView } from '../utils/present-business-options';
import { NotReceivingList } from './not-receiving-list';

interface BusinessPickerProps {
  readonly options: BusinessOptionsView;
  readonly value: string;
  readonly onChange: (businessId: string) => void;
  /**
   * 줄 오른쪽 자리(값·`전국 값` 표지)다. entity끼리 부르지 않으므로(09 §9.1 규칙 10) 값 칸 entity가 그린 것을 화면이 채운다.
   * 고른 사업장의 것은 고르기 칸에도 붙는다. 고르기 칸은 단추이고 줄은 라디오라, 여기에는 초점을 받지 않는 표시(글·표지)만 넣는다 —
   * 단추·링크·팁 trigger를 넣으면 단추 안에 단추가 생긴다.
   */
  readonly trailing?: (businessId: string) => ReactNode;
}

// 목록이 Select·Combobox가 아닌 까닭: listbox 안에 `값 안 받는 곳` 접는 단추를 두면 방향키·낭독이 깨진다. 그래서 고를 수 있는 줄만
// 라디오 묶음이고, 고를 수 없는 줄은 그 아래 접은 목록이다(09 §9.2). 사업장은 10곳 안팎이라 입력 거름을 두지 않는다.
export function BusinessPicker({ options, value, onChange, trailing }: BusinessPickerProps) {
  const [open, setOpen] = useState(false);
  const selected = options.receiving.find((business) => business.businessId === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='bare'
        className='flex h-row cursor-pointer w-full items-center justify-between gap-2 rounded-row border border-line bg-panel px-3 text-label font-semibold text-ink-1 outline-none hover:bg-press focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand [&>svg]:text-ink-3'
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
        className='max-h-[min(320px,var(--available-height))] w-(--anchor-width) p-1.5'
      >
        <RadioGroup
          aria-label='사업장'
          className='gap-0'
          value={value}
          // 라디오는 방향키로 옮기면 곧바로 고른다. 그때 닫으면 키보드로는 바로 옆 줄까지만 갈 수 있어, 값은 바로 알리되 목록은
          // 누름(클릭·Space)이나 Enter로만 닫는다.
          onValueChange={(next) => onChange(String(next))}
        >
          {options.receiving.map((business) => (
            <RadioGroupChip
              key={business.businessId}
              value={business.businessId}
              onClick={() => setOpen(false)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') setOpen(false);
              }}
              className='h-row w-full justify-between rounded-row bg-transparent px-2.5 text-table font-semibold text-ink-1 hover:bg-press focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand data-checked:bg-press data-checked:font-semibold data-checked:text-ink-1'
            >
              <span className='truncate'>{business.name}</span>
              {trailing?.(business.businessId)}
            </RadioGroupChip>
          ))}
        </RadioGroup>
        {options.foldLabel === null ? null : (
          <NotReceivingList label={options.foldLabel} businesses={options.notReceiving} />
        )}
      </PopoverContent>
    </Popover>
  );
}
