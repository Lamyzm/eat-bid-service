/**
 * @module 책임: 고객 목록 표 위 도구 줄의 찾기 칸과, 고객이 많을 때만 나오는 최근 변경·정렬 고르기를 그린다(admin-area §7 머리).
 * 고객을 고르면 같은 자리가 일괄 연장 줄로 바뀐다.
 */
'use client';

import { useEffect, useRef } from 'react';

import { OptionSelect } from '@/app/(admin)/admin/customers/_components/option-select';
import {
  CHANGED_TEXT,
  CUSTOMER_CHANGED,
  CUSTOMER_SORTS,
  SORT_TEXT,
  type CustomerChangedFilter,
  type CustomerSort
} from '@/app/(admin)/admin/customers/_utils/customer-search';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';

import { customerQueryMaxLength } from '../hooks/use-customer-list';

/** `최근 변경`·`정렬`이 나타나는 고객 수다. 줄이 적을 때는 쓸 일이 없는 장치가 자리를 차지하지 않게 한다. */
export const orderControlsThreshold = 20;

const CHANGED_OPTIONS = CUSTOMER_CHANGED.map((value) => ({ value, label: CHANGED_TEXT[value] }));
const SORT_OPTIONS = CUSTOMER_SORTS.map((value) => ({ value, label: SORT_TEXT[value] }));

interface ListToolsProps {
  readonly totalCustomers: number;
  readonly q: string;
  readonly onQ: (q: string) => void;
  readonly changed: CustomerChangedFilter;
  readonly onChanged: (changed: CustomerChangedFilter) => void;
  readonly sort: CustomerSort;
  readonly onSort: (sort: CustomerSort) => void;
  /** 일괄 연장 줄을 닫고 돌아왔는지다. 누른 단추가 사라졌으므로 초점을 찾기 칸이 이어받는다. */
  readonly takeFocus: boolean;
}

export function ListTools(props: ListToolsProps) {
  const search = useRef<HTMLInputElement>(null);
  const { takeFocus } = props;
  useEffect(() => {
    if (takeFocus) search.current?.focus();
  }, [takeFocus]);
  const showOrder =
    props.totalCustomers > orderControlsThreshold ||
    props.changed !== 'all' ||
    props.sort !== 'ends';
  return (
    <div className='flex min-h-11 flex-wrap items-center gap-2.5'>
      <div className='relative w-full sm:w-90'>
        <Icons.search
          aria-hidden
          className='pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3'
        />
        <Input
          ref={search}
          type='search'
          value={props.q}
          maxLength={customerQueryMaxLength}
          onChange={(event) => props.onQ(event.target.value)}
          placeholder='이름, 상호, 사업자번호로 찾기'
          autoComplete='off'
          aria-label='고객 찾기'
          className='h-11 ps-11 text-control'
        />
      </div>
      {showOrder ? (
        <div className='ms-auto flex flex-wrap gap-2'>
          <OptionSelect
            label='최근 변경'
            options={CHANGED_OPTIONS}
            value={props.changed}
            onValueChange={props.onChanged}
          />
          <OptionSelect
            label='정렬'
            options={SORT_OPTIONS}
            value={props.sort}
            onValueChange={props.onSort}
          />
        </div>
      ) : null}
    </div>
  );
}
