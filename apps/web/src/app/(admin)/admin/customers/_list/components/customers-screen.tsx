/**
 * @module 책임: 고객 목록 화면을 조립한다 — 주소의 거르기·정렬·쪽과 화면 상태인 검색어·고른 줄을 들고, 칩·검색 줄·오늘 연장 띠·일괄
 * 연장 띠·표·쪽 나누기를 한 화면에 놓는다(admin-area §7).
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useQueryStates } from 'nuqs';
import { useState } from 'react';

import type { OperatorCustomerListRead, OperatorCustomerSummary } from '@/api/operator';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import {
  customerSearchParsers,
  normalizePage,
  type CustomerSearch
} from '@/app/(admin)/admin/customers/_utils/customer-search';
import { kstDateOf } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import { customerNameText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { useCustomerList } from '../hooks/use-customer-list';
import { todayExtensionOf } from '../utils/extension-plan';
import { BulkBand } from './bulk-band';
import { CustomerFilters } from './customer-filters';
import { CustomerTable } from './customer-table';
import { TodayBand } from './today-band';

interface CustomersScreenProps {
  readonly initial: OperatorCustomerListRead;
  readonly initialSearch: CustomerSearch;
}

export function CustomersScreen({ initial, initialSearch }: CustomersScreenProps) {
  const [search, setSearch] = useQueryStates(customerSearchParsers, {
    history: 'push',
    scroll: false
  });
  const page = normalizePage(search.page);
  const current: CustomerSearch = { ...search, page };
  const [q, setQ] = useState('');
  const [selected, setSelected] = useState<ReadonlyMap<string, OperatorCustomerSummary>>(new Map());
  const list = useCustomerList({ search: current, q, initialSearch, initial });

  if (list.read.kind === 'forbidden') {
    return (
      <PageFrame labelledBy='customers-title' slot='admin-customers'>
        <PageHeader id='customers-title' title='고객' />
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      </PageFrame>
    );
  }

  const response = list.read.response;
  // 화면의 오늘과 미리보기의 지금은 서버가 답한 시각이다. 컴포넌트 안에서 시계를 읽지 않는다.
  const now = Temporal.Instant.from(response.asOf);
  const today = kstDateOf(now);
  const nameOf = (customer: OperatorCustomerSummary) =>
    customerNameText(customer.name, customer.createdAt, today);
  const todayItems = response.items.flatMap((customer) => {
    const extension = todayExtensionOf(customer, today);
    return extension === null ? [] : [{ ...extension, name: nameOf(customer) }];
  });
  const first = response.total === 0 ? 0 : (response.page - 1) * response.pageSize + 1;
  const last = Math.min(response.total, response.page * response.pageSize);
  const pages = Math.max(1, Math.ceil(response.total / response.pageSize));

  const goPage = (next: number) => void setSearch({ page: next === 1 ? null : next });
  const select = (workspaceId: string, checked: boolean) =>
    setSelected((previous) => {
      const next = new Map(previous);
      const customer = response.items.find((item) => item.workspaceId === workspaceId);
      if (checked && customer !== undefined) next.set(workspaceId, customer);
      else next.delete(workspaceId);
      return next;
    });
  const selectPage = (checked: boolean) =>
    setSelected((previous) => {
      const next = new Map(previous);
      for (const customer of response.items) {
        if (checked) next.set(customer.workspaceId, customer);
        else next.delete(customer.workspaceId);
      }
      return next;
    });

  return (
    <PageFrame labelledBy='customers-title' slot='admin-customers' className='gap-4 pt-5'>
      <PageHeader id='customers-title' title='고객' aside={`${response.counts.all}곳`} />
      <CustomerFilters
        counts={response.counts}
        totalCustomers={response.counts.all}
        state={current.state}
        onState={(state) => void setSearch({ state: state === 'all' ? null : state, page: null })}
        q={q}
        onQ={(next) => {
          setQ(next);
          if (page !== 1) goPage(1);
        }}
        changed={current.changed}
        onChanged={(changed) =>
          void setSearch({ changed: changed === 'all' ? null : changed, page: null })
        }
        sort={current.sort}
        onSort={(sort) => void setSearch({ sort: sort === 'ends' ? null : sort, page: null })}
      />
      {list.failed ? (
        <Alert variant='destructive'>
          <Icons.alertCircle aria-hidden />
          <AlertDescription>목록을 불러오지 못했어요. 잠시 뒤 다시 골라 주세요.</AlertDescription>
        </Alert>
      ) : null}
      <TodayBand items={todayItems} today={today} />
      {selected.size === 0 ? null : (
        <BulkBand
          selected={[...selected.values()]}
          nameOf={nameOf}
          today={today}
          onDone={() => setSelected(new Map())}
        />
      )}
      <div className='rounded-panel bg-panel' aria-busy={list.fetching || undefined}>
        {response.items.length === 0 ? (
          <p className='px-4 py-10 text-center text-body text-ink-2'>
            {list.searching ? '찾는 고객이 없어요' : '이 칸에 고객이 없어요'}
          </p>
        ) : (
          <CustomerTable
            items={response.items}
            nameOf={nameOf}
            extendedOf={(customer) => todayExtensionOf(customer, today)}
            selected={new Set(selected.keys())}
            onSelect={select}
            onSelectPage={selectPage}
            today={today}
            now={now}
          />
        )}
        <nav
          aria-label='쪽'
          className='flex items-center justify-between gap-3 px-3.5 py-3 text-label text-ink-3'
        >
          <span className='tabular-nums'>
            {first}–{last} / {response.total}
          </span>
          <span className='flex items-center gap-1.5'>
            <Button
              variant='outline'
              size='icon'
              aria-label='이전 쪽'
              disabled={response.page <= 1}
              onClick={() => goPage(response.page - 1)}
            >
              <Icons.chevronLeft aria-hidden />
            </Button>
            <span className='tabular-nums'>
              {response.page} / {pages}
            </span>
            <Button
              variant='outline'
              size='icon'
              aria-label='다음 쪽'
              disabled={response.page >= pages}
              onClick={() => goPage(response.page + 1)}
            >
              <Icons.chevronRight aria-hidden />
            </Button>
          </span>
        </nav>
      </div>
    </PageFrame>
  );
}
