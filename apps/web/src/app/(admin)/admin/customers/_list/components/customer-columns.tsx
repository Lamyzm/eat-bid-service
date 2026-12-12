/**
 * @module 책임: 고객 표의 열 정의(머리글·칸·정렬 여부·꼴)와 칸이 읽는 화면 값의 context를 소유한다(admin-area §7 줄). 열은 모듈에서 한
 * 번만 만들고, 고른 줄·오늘·이름 같은 화면마다 다른 값은 context로 칸에 건넨다 — 렌더마다 열을 새로 만들면 칸 부품이 매번 바뀐다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { createContext, use } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Checkbox } from '@/shared/ui/checkbox';
import { ToneTag } from '@/shared/ui/tone-tag';
import { DismissNewCustomer } from '@/app/(admin)/admin/customers/_components/dismiss-new-customer';
import {
  expiryText,
  maskedEmail,
  passStateLabel
} from '@/app/(admin)/admin/customers/_utils/present-customer';
import type { TodayExtension } from '../utils/extension-plan';
import type { NoteSnippet } from '../utils/note-match';
import { RowExtendCell } from './row-extend-cell';

export interface CustomerCellView {
  readonly items: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly extendedOf: (customer: OperatorCustomerSummary) => TodayExtension | null;
  /** 검색어가 연락 기록 글로만 걸린 줄의 머리(`연락 기록 12-03 · `)와 조각이다. 다른 칸으로 걸렸거나 검색어가 없으면 null이다. */
  readonly matchOf: (
    customer: OperatorCustomerSummary
  ) => { readonly head: string; readonly snippet: NoteSnippet } | null;
  readonly selected: ReadonlySet<string>;
  readonly onSelect: (workspaceId: string, checked: boolean) => void;
  readonly onSelectPage: (checked: boolean) => void;
  readonly today: Temporal.PlainDate;
  readonly now: Temporal.Instant;
  /** 이 화면에서 새 고객에서 뺀 줄과 그 시각이다. */
  readonly dismissed: ReadonlyMap<string, string>;
  readonly onDismissed: (workspaceId: string, at: string) => void;
}

export const CustomerCellContext = createContext<CustomerCellView | null>(null);

function useCellView(): CustomerCellView {
  const view = use(CustomerCellContext);
  if (view === null) throw new Error('고객 표 칸은 CustomerCellContext 안에서만 그린다');
  return view;
}

type CustomerCell = { readonly customer: OperatorCustomerSummary };

function SelectPageHead() {
  const { items, selected, onSelectPage } = useCellView();
  const picked = items.filter((customer) => selected.has(customer.workspaceId)).length;
  return (
    <Checkbox
      aria-label='이 페이지의 고객 모두 고르기'
      checked={items.length > 0 && picked === items.length}
      indeterminate={picked > 0 && picked < items.length}
      onCheckedChange={(checked) => onSelectPage(checked)}
    />
  );
}

function SelectCell({ customer }: CustomerCell) {
  const { nameOf, selected, onSelect } = useCellView();
  return (
    <Checkbox
      aria-label={`${nameOf(customer)} 고르기`}
      checked={selected.has(customer.workspaceId)}
      onCheckedChange={(checked) => onSelect(customer.workspaceId, checked)}
    />
  );
}

function NameCell({ customer }: CustomerCell) {
  const { nameOf, matchOf } = useCellView();
  const match = matchOf(customer);
  return (
    <>
      <Link
        href={buildCustomerRoute(customer.workspaceId)}
        className='font-bold text-ink-1 hover:underline'
      >
        {nameOf(customer)}
      </Link>
      {customer.payerName === null ? null : (
        <span className='block text-label text-ink-3'>입금자 {customer.payerName}</span>
      )}
      {match === null ? null : (
        // 조각이 길어도 고객 칸을 넓혀 옆 칸을 밀어내지 않게, 줄을 접어 고객 이름 폭 안에서 두 줄로 보인다.
        <span className='block max-w-72 text-label break-keep whitespace-normal text-ink-3'>
          {match.head}
          {match.snippet.before}
          {/* 왜 걸렸는지 한눈에 보이게 걸린 말만 진하게 한다. 색만으로 전하지 않도록 굵기를 쓴다. */}
          <mark className='bg-transparent font-bold text-ink-2'>{match.snippet.hit}</mark>
          {match.snippet.after}
        </span>
      )}
    </>
  );
}

function BusinessCell({ customer }: CustomerCell) {
  return (
    <span className='inline-flex items-center gap-1.5'>
      <span className='text-ink-3'>
        {customer.businessCount === 0 ? '사업장 없음' : `사업장 ${customer.businessCount}`}
      </span>
      {customer.sameNumberBusinessCount === 0 ? null : (
        <ToneTag tone='caution'>같은 사업자번호 {customer.sameNumberBusinessCount}</ToneTag>
      )}
      {customer.noValueBusinessCount === 0 ? null : (
        <ToneTag tone='caution'>값 못 받음 {customer.noValueBusinessCount}</ToneTag>
      )}
    </span>
  );
}

function PassCell({ customer }: CustomerCell) {
  const state = passStateLabel(customer.pass.state, customer.isNew);
  return <ToneTag tone={state.tone}>{state.text}</ToneTag>;
}

function EndsCell({ customer }: CustomerCell) {
  const { today } = useCellView();
  return customer.pass.endsAt === null ? null : expiryText(customer.pass.endsAt, today);
}

function ExtendCell({ customer }: CustomerCell) {
  const { nameOf, extendedOf, today, now, dismissed, onDismissed } = useCellView();
  const name = nameOf(customer);
  return (
    // 빼기는 연장 아래에 쌓는다 — 옆에 두면 이 칸이 넓어져 표가 더 넘친다. 1366 폭의 표 넘침 자체는 이 변경 전부터다(#701).
    <span className='flex flex-col items-start gap-2'>
      <RowExtendCell
        customer={customer}
        label={name}
        today={today}
        now={now}
        extended={extendedOf(customer)}
      />
      {customer.isNew || dismissed.has(customer.workspaceId) ? (
        <DismissNewCustomer
          workspaceId={customer.workspaceId}
          customerName={name}
          dismissedAt={dismissed.get(customer.workspaceId) ?? null}
          today={today}
          fallbackFocusId='customers-title'
          align='start'
          onDismissed={(at) => onDismissed(customer.workspaceId, at)}
        />
      ) : null}
    </span>
  );
}

const HEAD = 'px-3 text-label font-medium text-ink-3';

/**
 * 열 id 중 `number`·`name`·`ends`는 주소의 정렬 값과 같다(`../utils/column-sort`). 나머지 열은 서버 정렬이 없어 머리글을 누를 수 없다.
 * 정렬 열의 `accessorFn`은 줄을 늘어놓는 데 쓰이지 않지만(서버 정렬) TanStack은 값을 읽을 길이 없는 열을 정렬할 수 없다고 본다.
 */
export const CUSTOMER_COLUMNS: ColumnDef<OperatorCustomerSummary>[] = [
  {
    id: 'select',
    enableSorting: false,
    meta: { headClassName: 'w-10 px-3', cellClassName: 'px-3' },
    header: SelectPageHead,
    cell: ({ row }) => <SelectCell customer={row.original} />
  },
  {
    id: 'number',
    accessorFn: (customer) => customer.workspaceId,
    header: '고객 번호',
    meta: {
      headClassName: cn(HEAD, 'text-right'),
      cellClassName: 'px-3 text-right text-ink-3 tabular-nums'
    },
    cell: ({ row }) => row.original.workspaceId
  },
  {
    id: 'name',
    accessorFn: (customer) => customer.name,
    header: '고객',
    meta: { headClassName: HEAD, cellClassName: 'px-3' },
    cell: ({ row }) => <NameCell customer={row.original} />
  },
  {
    id: 'login',
    header: '로그인',
    enableSorting: false,
    meta: { headClassName: HEAD, cellClassName: 'px-3 text-label text-ink-3' },
    cell: ({ row }) =>
      row.original.loginEmails.length === 0
        ? '–'
        : row.original.loginEmails.map(maskedEmail).join(', ')
  },
  {
    id: 'business',
    header: '사업장',
    enableSorting: false,
    meta: { headClassName: HEAD, cellClassName: 'px-3' },
    cell: ({ row }) => <BusinessCell customer={row.original} />
  },
  {
    id: 'pass',
    header: '이용권',
    enableSorting: false,
    meta: { headClassName: HEAD, cellClassName: 'px-3' },
    cell: ({ row }) => <PassCell customer={row.original} />
  },
  {
    id: 'ends',
    accessorFn: (customer) => customer.pass.endsAt,
    header: '만료일',
    meta: { headClassName: HEAD, cellClassName: 'px-3 text-label tabular-nums' },
    cell: ({ row }) => <EndsCell customer={row.original} />
  },
  {
    id: 'monthBids',
    header: '이번 달 넣은 공고',
    enableSorting: false,
    meta: { headClassName: cn(HEAD, 'text-right'), cellClassName: 'px-3 text-right tabular-nums' },
    cell: ({ row }) => row.original.monthBidCount
  },
  {
    id: 'extend',
    header: '연장',
    enableSorting: false,
    meta: { headClassName: HEAD, cellClassName: 'px-3' },
    cell: ({ row }) => <ExtendCell customer={row.original} />
  }
];
