/**
 * @module 책임: 고객 목록 화면을 조립한다 — 주소의 거르기·정렬·쪽과 화면 상태인 검색어·펼친 줄을 들고, 상태 띠·도구 줄·표(좁은
 * 화면은 카드)·쪽 이동 줄, 체험 계정으로 가는 링크를 한 화면에 놓는다(admin-area §7). 도구 줄은 고객을 고르는 동안 일괄 연장 줄로 바뀐다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import { useQueryStates } from 'nuqs';
import { useState } from 'react';

import type { OperatorCustomerListRead, OperatorCustomerSummary } from '@/api/operator';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import {
  customerListHref,
  customerSearchParsers,
  normalizePage,
  type CustomerSearch
} from '@/app/(admin)/admin/customers/_utils/customer-search';
import { customerNameText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Alert, AlertDescription } from '@/shared/ui/alert';
import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { TablePagination } from '@/shared/ui/table-pagination';

import { useBulkExtension } from '../hooks/use-bulk-extension';
import { useCustomerList } from '../hooks/use-customer-list';
import { usePinnedRows } from '../hooks/use-pinned-rows';
import { noteMatchHead, noteSnippet } from '../utils/note-match';
import { extendedSummary } from '../utils/pinned-rows';
import { isSelectable } from '../utils/present-row';
import { BulkRow } from './bulk-row';
import { CustomerCards } from './customer-cards';
import type { CustomerRowView } from './customer-columns';
import { CustomerTable } from './customer-table';
import { LIST_HEADING_ID } from './extend-cell';
import { ListTools } from './list-tools';
import { StateStrip } from './state-strip';

interface CustomersScreenProps {
  readonly initial: OperatorCustomerListRead;
  readonly initialSearch: CustomerSearch;
  /** 고객과 같은 화면을 점검하는 체험 계정의 번호다. 만들지 않았으면 null이다. */
  readonly trialWorkspaceId: string | null;
}

type ListResponse = Extract<OperatorCustomerListRead, { readonly kind: 'customers' }>['response'];

export function CustomersScreen({
  initial,
  initialSearch,
  trialWorkspaceId
}: CustomersScreenProps) {
  const [search, setSearch] = useQueryStates(customerSearchParsers, {
    history: 'push',
    scroll: false
  });
  const current: CustomerSearch = { ...search, page: normalizePage(search.page) };
  const [q, setQ] = useState('');
  const list = useCustomerList({ search: current, q, initialSearch, initial });

  return (
    <PageFrame
      width='panels'
      labelledBy={LIST_HEADING_ID}
      slot='admin-customers'
      className='gap-5 pt-6 lg:pt-6'
    >
      <PageHeader id={LIST_HEADING_ID} title='고객' />
      {list.read.kind === 'forbidden' ? (
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      ) : (
        <CustomerBoard
          list={list}
          response={list.read.response}
          current={current}
          setSearch={setSearch}
          q={q}
          setQ={setQ}
        />
      )}
      {/* 체험 계정은 고객이 아니라 목록과 고객 수에 넣지 않는다(ADR 0159). 여기가 그 계정의 화면으로 가는 하나뿐인 길이다. */}
      {trialWorkspaceId === null ? null : (
        <Link
          href={buildCustomerRoute(trialWorkspaceId)}
          className={cn(buttonVariants({ variant: 'link', size: 'sm' }), 'justify-self-start px-0')}
        >
          체험 계정
        </Link>
      )}
    </PageFrame>
  );
}

function CustomerBoard({
  list,
  response,
  current,
  setSearch,
  q,
  setQ
}: {
  readonly list: ReturnType<typeof useCustomerList>;
  readonly response: ListResponse;
  readonly current: CustomerSearch;
  /** `null`은 그 조건을 주소에서 빼 기본값으로 돌린다. */
  readonly setSearch: (next: {
    readonly [Key in keyof CustomerSearch]?: CustomerSearch[Key] | null;
  }) => unknown;
  readonly q: string;
  readonly setQ: (q: string) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const viewKey = JSON.stringify([current, list.q]);
  const { rows, pin } = usePinnedRows(viewKey, response.items, list.stale);
  const bulk = useBulkExtension({
    viewKey,
    rows,
    onExtended: (workspaceIds) =>
      pin(workspaceIds.map((workspaceId) => ({ workspaceId, held: null })))
  });

  // 화면의 오늘과 미리보기의 지금은 서버가 답한 시각이다. 컴포넌트 안에서 시계를 읽지 않는다.
  const now = Temporal.Instant.from(response.asOf);
  const today = kstDateOf(now);
  const nameOf = (customer: OperatorCustomerSummary) =>
    customerNameText(customer.name, customer.createdAt, today);

  const goPage = (next: number) => void setSearch({ page: next === 1 ? null : next });
  // 정렬 고르기와 표 머리글이 같은 주소 값을 바꾼다. 정렬이 바뀌면 첫 쪽부터 본다.
  const sortBy = (sort: CustomerSearch['sort']) =>
    void setSearch({ sort: sort === 'ends' ? null : sort, page: null });

  const view: CustomerRowView = {
    items: rows,
    nameOf,
    matchOf: (customer) => {
      const note = list.noteMatches.get(customer.workspaceId);
      return note === undefined
        ? null
        : { head: noteMatchHead(note, today), snippet: noteSnippet(note.body, list.q) };
    },
    selected: bulk.picked,
    onSelect: (workspaceId, checked) => bulk.pick([workspaceId], checked),
    onSelectPage: (checked) =>
      bulk.pick(
        rows.filter(isSelectable).map((customer) => customer.workspaceId),
        checked
      ),
    openId,
    onToggle: (workspaceId) => setOpenId(openId === workspaceId ? null : workspaceId),
    onStart: bulk.drop,
    onExtended: (customer, accountPass) => {
      pin([{ workspaceId: customer.workspaceId, held: extendedSummary(customer, accountPass) }]);
      // 답을 기다리는 동안 고르기 칸을 다시 켰으면 한 번 더 뺀다.
      bulk.drop(customer.workspaceId);
    },
    isSending: bulk.isSending,
    today,
    now
  };

  return (
    <>
      <StateStrip
        counts={response.counts}
        state={current.state}
        onState={(state) => void setSearch({ state: state === 'all' ? null : state, page: null })}
      />
      {/* 격자가 아니라 세로 줄이다. 격자 칸 안에서는 일괄 연장 줄이 자기 칸을 벗어나 위에 붙지 못한다. */}
      <div className='flex flex-col gap-3'>
        <BulkRow bulk={bulk} nameOf={nameOf} today={today}>
          <ListTools
            totalCustomers={response.counts.all}
            q={q}
            onQ={(next) => {
              setQ(next);
              if (current.page !== 1) goPage(1);
            }}
            changed={current.changed}
            onChanged={(changed) =>
              void setSearch({ changed: changed === 'all' ? null : changed, page: null })
            }
            sort={current.sort}
            onSort={sortBy}
            takeFocus={bulk.returned}
          />
        </BulkRow>
        {list.failed ? (
          <Alert variant='destructive'>
            <Icons.alertCircle aria-hidden />
            <AlertDescription>목록을 불러오지 못했어요. 잠시 뒤 다시 눌러 주세요.</AlertDescription>
          </Alert>
        ) : null}
        <div
          className={cn(
            '@container/customers overflow-clip rounded-panel bg-panel transition-opacity',
            list.stale && 'opacity-60'
          )}
          aria-busy={list.fetching || undefined}
        >
          {rows.length === 0 ? (
            <EmptyList anyCustomer={response.counts.all > 0 || list.searching} />
          ) : (
            <>
              {/* 표는 열 폭을 더하면 944는 있어야 `외 N곳`까지 들어간다. 그보다 좁으면 카드로 바꾼다. */}
              <div className='hidden @min-[59rem]/customers:block'>
                <CustomerTable view={view} sort={current.sort} onSort={sortBy} />
              </div>
              <div className='@min-[59rem]/customers:hidden'>
                <CustomerCards view={view} />
              </div>
            </>
          )}
        </div>
        {response.total > response.pageSize ? (
          <TablePagination
            page={response.page}
            pageSize={response.pageSize}
            total={response.total}
            unit='명'
            hrefFor={(next) => customerListHref(current, next)}
            onPage={goPage}
          />
        ) : null}
      </div>
    </>
  );
}

function EmptyList({ anyCustomer }: { readonly anyCustomer: boolean }) {
  return (
    <div className='grid h-70 content-center justify-items-center gap-1 text-center text-control text-ink-3'>
      <p className='text-body font-bold text-ink-1'>
        {anyCustomer ? '찾는 고객이 없어요' : '아직 고객이 없어요'}
      </p>
      {anyCustomer ? null : <p>가입하면 여기에 새 고객으로 나와요.</p>}
    </div>
  );
}
