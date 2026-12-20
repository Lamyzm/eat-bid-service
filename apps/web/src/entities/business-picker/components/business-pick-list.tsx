/**
 * @module 책임: 여러 곳 사업장 고르기 펼침 안의 찾기 칸·체크 목록·아래 줄을 shadcn Command 위에 두 꼴로 그린다 — 홈·결과의 줄 목록(앞 네모 체크,
 * 맨 위 `전체 사업장`)과 공고 상세의 펼침 한 꼴(머리·안내, 끝 동그라미 체크, `초기화 · 적용`)(시안 `1797778559-692d` `firmpick.js`).
 */
'use client';

import type { ReactNode, Ref } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Command, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';
import { Icons } from '@/shared/ui/icons';

import {
  pendingCountText,
  pickerTag,
  type PickerBusiness,
  type PickerMode
} from '../utils/present-business-picker';

const ALL_VALUE = '__all__';

export interface BusinessPickListProps {
  readonly mode: PickerMode;
  readonly businesses: readonly PickerBusiness[];
  readonly pending: readonly string[];
  readonly query: string;
  readonly onQueryChange: (query: string) => void;
  readonly onToggle: (businessId: string) => void;
  readonly onToggleAll: () => void;
  readonly onApply: () => void;
  /** 공고 상세 `초기화`다. 없으면 단추를 두지 않는다. */
  readonly onReset?: () => void;
  readonly marker?: (order: number | null) => ReactNode;
  readonly inputRef: Ref<HTMLInputElement>;
}

/** 찾기는 이름 안의 부분일치다(시안 `n.includes(q)`). 흐린 일치(fuzzy)는 `푸드`로 찾을 때 이름에 없는 글자 순서까지 맞춰 엉뚱한 줄을 남긴다. */
function matches(business: PickerBusiness, query: string): boolean {
  const needle = query.trim();
  return needle === '' || business.name.includes(needle);
}

/** 앞 네모 체크(홈·결과). 모두·일부·없음 셋이고 줄의 `aria-checked`가 뜻을 말하므로 이 표시는 꾸밈이다. */
function SquareCheck({ state }: { readonly state: 'on' | 'mixed' | 'off' }) {
  return (
    <span
      aria-hidden
      data-state={state}
      className={cn(
        'grid size-4.5 shrink-0 place-items-center rounded-badge border-[1.5px]',
        state === 'off' ? 'border-ink-4 bg-panel' : 'border-ink-1 bg-ink-1 text-background'
      )}
    >
      {state === 'on' ? <Icons.check className='size-3 [stroke-width:2.5]' /> : null}
      {state === 'mixed' ? <span className='h-0.5 w-2 rounded-full bg-background' /> : null}
    </span>
  );
}

/** 끝 동그라미 체크(공고 상세 펼침 한 꼴 `.ci`). */
function CircleCheck({ on }: { readonly on: boolean }) {
  return (
    <span
      aria-hidden
      data-state={on ? 'on' : 'off'}
      className={cn(
        'ml-2 grid size-5 shrink-0 place-items-center rounded-full border-[1.5px]',
        on ? 'border-brand bg-brand text-on-brand' : 'border-ink-4'
      )}
    >
      {on ? <Icons.check className='size-3 [stroke-width:2.5]' /> : null}
    </span>
  );
}

// cmdk는 가리키지 않은 줄에도 `data-selected="false"`를 달아 Command 기본 꼴(`data-selected:bg-muted`)이 모든 줄을 칠한다. 가리킨 줄(방향키·마우스)만
// 눌림 회색이 되도록 `false`인 줄의 바탕을 지운다.
const ROW = {
  account:
    'min-h-10 cursor-pointer gap-2.5 rounded-row px-2.5 py-0 text-control text-ink-1 data-[selected=false]:bg-transparent!',
  auction:
    'h-10 cursor-pointer gap-2 rounded-row px-2 py-0 text-control font-medium text-ink-1 data-[selected=false]:bg-transparent!'
} as const;

export function BusinessPickList({
  mode,
  businesses,
  pending,
  query,
  onQueryChange,
  onToggle,
  onToggleAll,
  onApply,
  onReset,
  marker,
  inputRef
}: BusinessPickListProps) {
  const account = mode === 'account';
  const shown = businesses.filter((business) => matches(business, query));
  const allState =
    pending.length === businesses.length ? 'on' : pending.length === 0 ? 'off' : 'mixed';
  const countText = pendingCountText(mode, pending);
  return (
    <>
      {account ? null : (
        <div className='flex h-10 shrink-0 items-center gap-2 border-b border-line px-4 text-table font-semibold whitespace-nowrap text-ink-3'>
          <span>사업장</span>
          <span className='ml-auto pl-4 text-brand-strong'>{countText}</span>
        </div>
      )}
      {account ? null : (
        <p className='shrink-0 border-b border-line bg-surface px-4 py-2 text-table whitespace-nowrap text-ink-2'>
          결론은 처음 고른 사업장 기준이에요
        </p>
      )}
      {/* 걸러 내는 일은 위 `matches`가 한다. cmdk의 거름은 끈 채 방향키·Enter·가리킨 줄 표시만 쓴다 — 거름 점수로 줄 차례가 바뀌지 않게. */}
      <Command
        label='사업장 고르기'
        loop
        shouldFilter={false}
        className='min-h-0 flex-1 rounded-none! bg-transparent p-0'
      >
        <CommandInput
          ref={inputRef}
          look={account ? 'line' : 'box'}
          placeholder='사업장 찾기'
          value={query}
          onValueChange={onQueryChange}
        />
        <CommandList className={cn('max-h-80 min-h-0', account ? 'p-1.5' : 'p-2')}>
          {account && query.trim() === '' ? (
            <CommandItem
              value={ALL_VALUE}
              indicator={false}
              aria-checked={allState === 'on' ? 'true' : allState === 'mixed' ? 'mixed' : 'false'}
              onSelect={onToggleAll}
              className={cn(ROW.account, 'mb-1 rounded-b-none border-b border-line font-bold')}
            >
              <SquareCheck state={allState} />
              <span className='min-w-0 flex-1 truncate'>전체 사업장</span>
              <span className='text-table font-normal text-ink-3'>
                {formatCount(businesses.length, '곳')}
              </span>
            </CommandItem>
          ) : null}
          {shown.map((business) => {
            const order = pending.indexOf(business.businessId);
            const checked = order >= 0;
            const tag = pickerTag(mode, business);
            return (
              <CommandItem
                key={business.businessId}
                value={business.businessId}
                indicator={false}
                aria-checked={checked}
                data-checked={checked}
                onSelect={() => onToggle(business.businessId)}
                className={ROW[mode]}
              >
                {account ? <SquareCheck state={checked ? 'on' : 'off'} /> : null}
                {marker?.(checked ? order : null)}
                <span className='min-w-0 flex-1 truncate'>{business.name}</span>
                {tag === null ? null : (
                  <span className='shrink-0 text-table font-medium text-ink-3'>{tag}</span>
                )}
                {account ? null : <CircleCheck on={checked} />}
              </CommandItem>
            );
          })}
          {shown.length === 0 ? (
            <p className='px-2.5 py-3.5 text-label text-ink-3'>맞는 사업장이 없어요</p>
          ) : null}
        </CommandList>
      </Command>
      <div
        className={cn(
          'flex shrink-0 items-center gap-2 border-t border-line',
          account ? 'justify-between py-2 pr-2.5 pl-3.5' : 'p-2'
        )}
      >
        {account ? <span className='text-table text-ink-3'>{countText}</span> : null}
        {onReset === undefined ? null : (
          <Button
            variant='ghost'
            size='sm'
            onClick={onReset}
            className='h-10 cursor-pointer rounded-cta px-4 text-control font-semibold text-ink-2'
          >
            초기화
          </Button>
        )}
        {account ? null : <span className='flex-1' />}
        <Button
          size='sm'
          disabled={pending.length === 0}
          onClick={onApply}
          className={cn(
            'cursor-pointer bg-ink-1 text-background hover:bg-ink-2',
            account
              ? 'h-9 rounded-nav px-4 text-label font-bold'
              : 'h-10 rounded-cta px-4 text-control font-semibold'
          )}
        >
          적용
        </Button>
      </div>
    </>
  );
}
