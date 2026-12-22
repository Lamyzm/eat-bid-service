/**
 * @module 책임: 여러 곳 사업장 고르기 펼침 안을 펼침 한 꼴(제목 줄·찾기 칸·끝 동그라미 체크 목록·`초기화 · 적용`)로 shadcn Command 위에 그린다.
 * 홈·결과는 맨 위 `전체 사업장` 줄이 더 있고, 공고 상세는 제목 줄 아래 안내 한 줄과 줄 앞 고른 차례 표지가 더 있다(시안 `ana.js` 펼침 한 꼴, #1177).
 */
'use client';

import type { ReactNode, Ref } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Command, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';
import {
  PICK_LIST,
  PICK_ROW,
  PICK_SIZER,
  PickCheck,
  PickFoot,
  PickHead
} from '@/shared/ui/pick-panel';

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
  /** `초기화`다(홈·결과는 전체 사업장, 공고 상세는 처음 넣은 사업장으로). 없으면 단추를 두지 않는다. */
  readonly onReset?: () => void;
  readonly marker?: (order: number | null) => ReactNode;
  readonly inputRef: Ref<HTMLInputElement>;
}

/** 찾기는 이름 안의 부분일치다(시안 `n.includes(q)`). 흐린 일치(fuzzy)는 `푸드`로 찾을 때 이름에 없는 글자 순서까지 맞춰 엉뚱한 줄을 남긴다. */
function matches(business: PickerBusiness, query: string): boolean {
  const needle = query.trim();
  return needle === '' || business.name.includes(needle);
}

/** 줄 안의 표지·이름·짧은 말·끝 체크다. 목록 줄과 폭 받침이 같은 꼴로 그린다. `order`는 고른 차례이고 고르지 않았으면 -1이다. */
function RowBody({
  mode,
  business,
  order,
  marker
}: {
  readonly mode: PickerMode;
  readonly business: PickerBusiness;
  readonly order: number;
  readonly marker?: (order: number | null) => ReactNode;
}) {
  const checked = order >= 0;
  const tag = pickerTag(mode, business);
  return (
    <>
      {marker?.(checked ? order : null)}
      <span className='min-w-0 flex-1 truncate'>{business.name}</span>
      {tag === null ? null : (
        <span className='shrink-0 text-table font-medium text-ink-3'>
          <span className='sr-only'>, </span>
          {tag}
        </span>
      )}
      <PickCheck on={checked} />
    </>
  );
}

/** 홈·결과 맨 위 `전체 사업장` 줄의 안이다. 모두 고르면 체크, 일부면 가로줄, 없으면 빈 동그라미다. */
function AllRowBody({
  count,
  state
}: {
  readonly count: number;
  readonly state: 'on' | 'mixed' | 'off';
}) {
  return (
    <>
      <span className='min-w-0 flex-1 truncate'>전체 사업장</span>
      <span className='shrink-0 text-table font-medium text-ink-3'>
        <span className='sr-only'>, </span>
        {formatCount(count, '곳')}
      </span>
      <PickCheck on={state === 'on'} mixed={state === 'mixed'} />
    </>
  );
}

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
  return (
    <>
      <PickHead title='사업장' count={pendingCountText(mode, pending)} />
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
          look='box'
          placeholder='사업장 찾기'
          value={query}
          onValueChange={onQueryChange}
        />
        <CommandList label='사업장' className={PICK_LIST}>
          {account && query.trim() === '' ? (
            <CommandItem
              value={ALL_VALUE}
              indicator={false}
              aria-checked={allState === 'on' ? 'true' : allState === 'mixed' ? 'mixed' : 'false'}
              onSelect={onToggleAll}
              className={cn(PICK_ROW, 'mb-1 rounded-b-none border-b border-line font-bold')}
            >
              <AllRowBody count={businesses.length} state={allState} />
            </CommandItem>
          ) : null}
          {shown.map((business) => {
            const order = pending.indexOf(business.businessId);
            return (
              <CommandItem
                key={business.businessId}
                value={business.businessId}
                indicator={false}
                aria-checked={order >= 0}
                data-checked={order >= 0}
                onSelect={() => onToggle(business.businessId)}
                className={PICK_ROW}
              >
                <RowBody mode={mode} business={business} order={order} marker={marker} />
              </CommandItem>
            );
          })}
          {shown.length === 0 ? (
            <p aria-hidden className='px-2 py-3.5 text-label text-ink-3'>
              맞는 사업장이 없어요
            </p>
          ) : null}
        </CommandList>
        {/* 찾기 결과가 0곳이 된 것을 화면 읽기에 알린다. 목록(listbox) 안의 글은 읽히지 않아 목록 밖에 늘 있는 알림 자리를 둔다. */}
        <p role='status' className='sr-only'>
          {shown.length === 0 ? '맞는 사업장이 없어요' : ''}
        </p>
      </Command>
      {/* 펼침 폭 받침: 모든 줄을 보이지 않게 그려 찾는 동안 판 폭이 줄지 않는다(`PICK_SIZER`). */}
      <div aria-hidden className={cn(PICK_SIZER, 'px-2')}>
        {account ? (
          <div className={cn('flex items-center font-bold', PICK_ROW)}>
            <AllRowBody count={businesses.length} state='on' />
          </div>
        ) : null}
        {businesses.map((business) => (
          <div key={business.businessId} className={cn('flex items-center', PICK_ROW)}>
            <RowBody mode={mode} business={business} order={0} marker={marker} />
          </div>
        ))}
      </div>
      <PickFoot onReset={onReset} onApply={onApply} applyDisabled={pending.length === 0} />
    </>
  );
}
