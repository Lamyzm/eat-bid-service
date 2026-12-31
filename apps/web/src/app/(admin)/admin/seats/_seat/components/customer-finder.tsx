/** @module 책임: 자리 창 아래쪽에서 이름, 상호, 사업자번호로 고객을 찾고 `넣기`로 고르게 한다. 이미 들어 있는 고객은 `이미 넣음`이라고 적는다(#1600). */
'use client';

import { useState, type RefObject } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';
import { customerQueryMaxLength } from '@/app/(admin)/admin/_utils/customer-query';
import { seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';
import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Icons } from '@/shared/ui/icons';
import { Input } from '@/shared/ui/input';
import { LoadingButton } from '@/shared/ui/loading-button';
import { Skeleton } from '@/shared/ui/skeleton';

import { useCustomerSearch, type CustomerSearchState } from '../hooks/use-customer-search';
import { customerHint, customerNo } from '../utils/present-seat';

interface CustomerFinderProps {
  /** 찾는 칸이다. 찾기를 열거나 고객을 넣은 뒤 창이 초점을 이리로 보낸다. */
  readonly inputRef: RefObject<HTMLInputElement | null>;
  /** 이미 이 자리에 든 고객 번호다. */
  readonly seated: ReadonlySet<string>;
  readonly sendingId: string | null;
  readonly onAdd: (customer: Pick<OperatorCustomerSummary, 'workspaceId' | 'name'>) => void;
}

export function CustomerFinder({ inputRef, seated, sendingId, onAdd }: CustomerFinderProps) {
  const [q, setQ] = useState('');
  const search = useCustomerSearch(q);
  return (
    <section
      aria-label='고객 찾기'
      className='-mx-6 flex min-h-0 flex-1 flex-col border-t border-line pt-4'
    >
      <div className='relative mx-6 shrink-0'>
        <Icons.search
          aria-hidden
          className='pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-ink-3'
        />
        <Input
          ref={inputRef}
          type='search'
          value={q}
          maxLength={customerQueryMaxLength}
          onChange={(event) => setQ(event.target.value)}
          placeholder='이름, 상호, 사업자번호로 찾기'
          aria-label='이름, 상호, 사업자번호로 찾기'
          autoComplete='off'
          spellCheck={false}
          className='h-11 ps-11 text-control'
        />
      </div>
      {/* 결과만 구른다. 창이 아주 낮으면 결과의 최소 높이만큼 창 본문이 구른다. */}
      <div className='min-h-30 flex-1 overflow-y-auto overscroll-contain px-6 pt-1 pb-2'>
        <FoundCustomers search={search} seated={seated} sendingId={sendingId} onAdd={onAdd} />
      </div>
    </section>
  );
}

function FoundCustomers({
  search,
  seated,
  sendingId,
  onAdd
}: Omit<CustomerFinderProps, 'inputRef'> & { readonly search: CustomerSearchState }) {
  switch (search.kind) {
    case 'reading':
      return (
        <div className='grid gap-2 py-2'>
          <Skeleton className='h-10 w-full' />
          <Skeleton className='h-10 w-full' />
          <Skeleton className='h-10 w-full' />
        </div>
      );
    case 'failed':
      return <ReadFailure subject='고객 목록' onRetry={search.retry} />;
    case 'found':
      if (search.customers.length === 0) {
        return <p className='py-4 text-body text-ink-3'>찾는 고객이 없어요</p>;
      }
      return (
        <>
          <ul aria-label='찾은 고객' className='divide-y divide-line'>
            {search.customers.map((customer) => {
              const name = seatCustomerName(customer.name);
              return (
                <li key={customer.workspaceId} className='flex min-h-14 items-center gap-3 py-2'>
                  <span className='min-w-0 flex-1'>
                    <span className='flex flex-wrap items-baseline gap-x-2'>
                      <span className='text-body font-bold wrap-anywhere'>{name}</span>
                      <span className='text-label text-ink-3 tabular-nums'>
                        {customerHint(customer, search.q)}
                      </span>
                    </span>
                    <span className='block text-table leading-4 text-ink-3 tabular-nums'>
                      {customerNo(customer.workspaceId)}
                    </span>
                  </span>
                  {seated.has(customer.workspaceId) ? (
                    <span className='shrink-0 text-label text-ink-3'>이미 넣음</span>
                  ) : (
                    <LoadingButton
                      size='sm'
                      variant='outline'
                      aria-label={`${name}, ${customerNo(customer.workspaceId)} 넣기`}
                      loading={sendingId === customer.workspaceId}
                      disabled={sendingId !== null}
                      onClick={() => onAdd(customer)}
                    >
                      넣기
                    </LoadingButton>
                  )}
                </li>
              );
            })}
          </ul>
          {search.total > search.customers.length ? (
            <p className='py-2 text-label text-ink-3 tabular-nums'>
              고객 {formatCount(search.total, '명')} 가운데 {search.customers.length}명만 보여요.
              상호나 사업자번호로 찾아 주세요.
            </p>
          ) : null}
        </>
      );
  }
}
