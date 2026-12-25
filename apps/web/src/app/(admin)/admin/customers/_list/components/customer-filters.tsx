/**
 * @module 책임: 고객 목록의 상태 칩(곧 거르기, 0건 칩은 숨김)과 검색·최근 변경·정렬 줄을 그린다(admin-area §7 머리). 고객이 20곳 이하면
 * 검색·거르기 줄을 감추고 칩만 둔다 — 줄이 적을 때 빈 장치가 화면을 차지하지 않게.
 */
'use client';

import type { OperatorCustomerStateCounts } from '@/api/operator';
import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';

import { OptionSelect } from '@/app/(admin)/admin/customers/_components/option-select';
import {
  CHANGED_TEXT,
  CUSTOMER_CHANGED,
  CUSTOMER_SORTS,
  SORT_TEXT,
  type CustomerChangedFilter,
  type CustomerSort,
  type CustomerStateFilter
} from '@/app/(admin)/admin/customers/_utils/customer-search';
import { customerQueryMaxLength } from '../hooks/use-customer-list';

const CHIPS: readonly {
  readonly state: CustomerStateFilter;
  // `over`는 칸 수를 함께 물은 응답에만 있는 수라 이 목록의 칩이 되지 않는다.
  readonly count: Exclude<keyof OperatorCustomerStateCounts, 'over'>;
  readonly text: string;
}[] = [
  { state: 'all', count: 'all', text: '전체' },
  { state: 'new', count: 'new', text: '새 고객' },
  { state: 'active', count: 'active', text: '이용 중' },
  { state: 'ending', count: 'ending', text: '만료 7일 전' },
  { state: 'expired', count: 'expired', text: '만료' },
  { state: 'no-value', count: 'noValue', text: '값 못 받는 사업장' }
];

/** `최근 변경`·`정렬`이 나타나는 고객 수다(시안 ①). 찾기 칸은 연락 기록 글도 찾으므로 고객 수와 상관없이 둔다(#695). */
export const searchBarThreshold = 20;

interface CustomerFiltersProps {
  readonly counts: OperatorCustomerStateCounts;
  readonly totalCustomers: number;
  readonly state: CustomerStateFilter;
  readonly onState: (state: CustomerStateFilter) => void;
  readonly q: string;
  readonly onQ: (q: string) => void;
  readonly changed: CustomerChangedFilter;
  readonly onChanged: (changed: CustomerChangedFilter) => void;
  readonly sort: CustomerSort;
  readonly onSort: (sort: CustomerSort) => void;
}

export function CustomerFilters(props: CustomerFiltersProps) {
  const { counts, state, onState } = props;
  // 칩을 고른 뒤 그 칩이 0이 되어도(마지막 고객을 연장 등) 고른 칩은 남긴다 — 사라지면 지금 무엇을 보는지 잃는다.
  const chips = CHIPS.filter(
    (chip) => chip.state === 'all' || chip.state === state || counts[chip.count] > 0
  );
  const showControls = props.totalCustomers > searchBarThreshold || props.changed !== 'all';
  return (
    <div className='grid gap-3.5'>
      <div role='group' aria-label='이용권 상태' className='flex flex-wrap gap-2'>
        {chips.map((chip) => (
          <button
            key={chip.state}
            type='button'
            aria-pressed={state === chip.state}
            onClick={() => onState(chip.state)}
            className={cn(
              'pressable inline-flex h-10 items-center gap-1.5 rounded-control border border-line bg-panel px-3 text-label text-ink-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none aria-pressed:border-transparent aria-pressed:bg-brand-weak aria-pressed:font-bold aria-pressed:text-brand-strong',
              chip.state === 'no-value' && state !== 'no-value' && 'text-caution'
            )}
          >
            {chip.text}
            <b className='text-ink-1 tabular-nums in-aria-pressed:text-brand-strong'>
              {counts[chip.count]}
            </b>
          </button>
        ))}
      </div>
      <div className='flex flex-wrap items-center gap-2'>
        <div className='relative min-w-64 flex-1'>
          <Icons.search
            aria-hidden
            className='pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-ink-3'
          />
          <Input
            type='search'
            value={props.q}
            maxLength={customerQueryMaxLength}
            onChange={(event) => props.onQ(event.target.value)}
            placeholder='이름·입금자·사업자번호·메일·연락 기록으로 찾기'
            autoComplete='off'
            aria-label='고객 찾기'
            className='h-10 ps-10 text-body'
          />
        </div>
        {showControls ? (
          <>
            <OptionSelect
              label='최근 변경'
              options={CUSTOMER_CHANGED.map((value) => ({ value, label: CHANGED_TEXT[value] }))}
              value={props.changed}
              onValueChange={props.onChanged}
            />
            <OptionSelect
              label='정렬'
              options={CUSTOMER_SORTS.map((value) => ({ value, label: SORT_TEXT[value] }))}
              value={props.sort}
              onValueChange={props.onSort}
            />
          </>
        ) : null}
      </div>
    </div>
  );
}
