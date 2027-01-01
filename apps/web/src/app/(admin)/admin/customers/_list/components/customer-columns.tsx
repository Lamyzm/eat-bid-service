/**
 * @module 책임: 고객 표의 열 정의(머리글·칸·정렬 여부·폭)와 칸이 읽는 화면 값의 context를 소유한다(admin-area §7 줄). 열은 모듈에서 한
 * 번만 만들고, 고른 줄·오늘·이름 같은 화면마다 다른 값은 context로 칸에 건넨다 — 렌더마다 열을 새로 만들면 칸 부품이 매번 바뀐다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import type { ColumnDef } from '@tanstack/react-table';
import Link from 'next/link';
import { createContext, use, type ReactNode } from 'react';

import type { OperatorAccountPass, OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Checkbox } from '@/shared/ui/checkbox';
import { ToneTag } from '@/shared/ui/tone-tag';

import type { NoteSnippet } from '../utils/note-match';
import { isSelectable, rowExpiryOf, rowStateOf, shownName } from '../utils/present-row';
import { AreaCell } from './area-cell';
import { BusinessCells } from './business-cells';
import { ExtendCell } from './extend-cell';
import { SlotCell } from './slot-cell';

export interface CustomerRowView {
  readonly items: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  /** 검색어가 연락 기록 글로만 걸린 줄의 머리(`연락 기록 12-03 · `)와 조각이다. 다른 칸으로 걸렸거나 검색어가 없으면 null이다. */
  readonly matchOf: (customer: OperatorCustomerSummary) => NoteMatchView | null;
  readonly selected: ReadonlySet<string>;
  readonly onSelect: (workspaceId: string, checked: boolean) => void;
  readonly onSelectPage: (checked: boolean) => void;
  /** 사업장을 모두 펼친 고객이다. 한 번에 하나만 펼친다. */
  readonly openId: string | null;
  readonly onToggle: (workspaceId: string) => void;
  readonly onExtended: (
    customer: OperatorCustomerSummary,
    accountPass: OperatorAccountPass
  ) => void;
  /** 일괄 연장을 보내는 중인 고객이다. 답이 올 때까지 그 줄의 연장 단추를 막는다. */
  readonly isSending: (workspaceId: string) => boolean;
  /** 줄의 단추로 연장이나 취소를 보내는 순간이다. 그 고객은 일괄 연장에서 빠진다. */
  readonly onStart: (workspaceId: string) => void;
  readonly today: Temporal.PlainDate;
  readonly now: Temporal.Instant;
}

export interface NoteMatchView {
  readonly head: string;
  readonly snippet: NoteSnippet;
}

export const CustomerRowContext = createContext<CustomerRowView | null>(null);

function useRowView(): CustomerRowView {
  const view = use(CustomerRowContext);
  if (view === null) throw new Error('고객 표 칸은 CustomerRowContext 안에서만 그린다');
  return view;
}

type CustomerCell = { readonly customer: OperatorCustomerSummary };

function SelectPageHead() {
  const { items, selected, onSelectPage } = useRowView();
  const selectable = items.filter(isSelectable);
  const picked = selectable.filter((customer) => selected.has(customer.workspaceId)).length;
  // 새 고객이나 만료된 고객만 거르면 고를 줄이 없다. 꺼진 칸을 두지 않고 열 이름만 남긴다.
  if (selectable.length === 0) return <span className='sr-only'>고르기</span>;
  return (
    <CheckArea name='이 페이지의 고객 모두 고르기'>
      <Checkbox
        checked={picked === selectable.length}
        indeterminate={picked > 0 && picked < selectable.length}
        onCheckedChange={(checked) => onSelectPage(checked)}
      />
    </CheckArea>
  );
}

/** 고르기 칸의 누르는 자리다. 칸은 20px이지만 줄 높이 안에서 44px을 눌러도 골라진다. */
function CheckArea({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <label className='-m-3 flex size-11 cursor-pointer items-center justify-center'>
      {children}
      <span className='sr-only'>{name}</span>
    </label>
  );
}

function SelectCell({ customer }: CustomerCell) {
  const { nameOf, selected, onSelect } = useRowView();
  if (!isSelectable(customer)) return null;
  return (
    <CheckArea name={`${nameOf(customer)} 고르기`}>
      <Checkbox
        checked={selected.has(customer.workspaceId)}
        onCheckedChange={(checked) => onSelect(customer.workspaceId, checked)}
      />
    </CheckArea>
  );
}

function NameCell({ customer }: CustomerCell) {
  const { nameOf } = useRowView();
  return (
    <>
      <Link
        href={buildCustomerRoute(customer.workspaceId)}
        // 이름이 길면 두 줄까지 접는다. 한 줄로 자르면 상호가 비슷한 고객을 구별하지 못한다.
        className='line-clamp-2 text-subhead leading-snug font-bold break-keep text-ink-1 hover:underline'
      >
        {shownName(customer, nameOf)}
      </Link>
      <span className='block text-table text-ink-3 tabular-nums'>고객 {customer.workspaceId}</span>
    </>
  );
}

function StateCell({ customer }: CustomerCell) {
  const state = rowStateOf(customer, useRowView().today);
  return <ToneTag tone={state.tone}>{state.text}</ToneTag>;
}

function ExpiryCell({ customer }: CustomerCell) {
  return <RowExpiryText customer={customer} today={useRowView().today} />;
}

export function RowExpiryText({
  customer,
  today
}: CustomerCell & { readonly today: Temporal.PlainDate }) {
  const expiry = rowExpiryOf(customer, today);
  return (
    <span className='grid text-control leading-snug tabular-nums'>
      <span className={cn(expiry.kind === 'expiry' && 'font-bold')}>{expiry.text}</span>
      {expiry.note === null ? null : (
        <span className={cn('text-table', expiry.late ? 'text-caution' : 'text-ink-3')}>
          {expiry.note}
        </span>
      )}
    </span>
  );
}

function ActionCell({ customer }: CustomerCell) {
  const { nameOf, today, now, onStart, onExtended, isSending } = useRowView();
  return (
    <ExtendCell
      customer={customer}
      name={nameOf(customer)}
      today={today}
      now={now}
      blocked={isSending(customer.workspaceId)}
      onStart={() => onStart(customer.workspaceId)}
      onExtended={(accountPass) => onExtended(customer, accountPass)}
    />
  );
}

function AssignedAreaCell({ customer }: CustomerCell) {
  return <AreaCell customer={customer} name={useRowView().nameOf(customer)} />;
}

function BusinessCell({ customer }: CustomerCell) {
  const { nameOf, openId, onToggle, matchOf } = useRowView();
  const match = matchOf(customer);
  return (
    <>
      <BusinessCells
        businesses={customer.businesses ?? []}
        customerName={nameOf(customer)}
        open={openId === customer.workspaceId}
        panelId={panelIdOf(customer)}
        onToggle={() => onToggle(customer.workspaceId)}
      />
      {match === null ? null : <NoteMatchText match={match} />}
    </>
  );
}

export function panelIdOf(customer: OperatorCustomerSummary): string {
  return `customer-${customer.workspaceId}-businesses`;
}

export function NoteMatchText({ match }: { readonly match: NoteMatchView }) {
  return (
    <span className='block text-table break-keep whitespace-normal text-ink-3'>
      {match.head}
      {match.snippet.before}
      {/* 왜 걸렸는지 한눈에 보이게 걸린 말만 진하게 한다. 색만으로 전하지 않도록 굵기를 쓴다. */}
      <mark className='bg-transparent font-bold text-ink-2'>{match.snippet.hit}</mark>
      {match.snippet.after}
    </span>
  );
}

const HEAD = 'h-11 px-2 text-table font-semibold text-ink-3';
const CELL = 'px-2 py-2.5';
// 넓은 표에서만 보이는 열이다. 좁은 표에서는 상호 칸이 그 자리를 쓴다. `hidden`으로 빼면 펼친 줄의 `colSpan`이 없는 열까지 세어 표에 빈 열이
// 하나 더 생기고, 줄을 펼칠 때마다 상호 칸이 좁아진다.
const WIDE_ONLY = 'overflow-hidden px-0 @7xl/customers:px-2';

/**
 * 폭은 머리글 칸이 정한다(고정 배치 표). 열 id 중 `name`·`ends`는 주소의 정렬 값과 같다(`../utils/column-sort`). 나머지 열은 서버 정렬이
 * 없거나 표에 열이 없어 머리글을 누를 수 없다. 정렬 열의 `accessorFn`은 줄을 늘어놓는 데 쓰이지 않지만(서버 정렬) TanStack은 값을 읽을
 * 길이 없는 열을 정렬할 수 없다고 본다.
 */
export const CUSTOMER_COLUMNS: ColumnDef<OperatorCustomerSummary>[] = [
  {
    id: 'select',
    enableSorting: false,
    meta: { headClassName: cn(HEAD, 'w-11 ps-4 pe-2'), cellClassName: 'ps-4 pe-2' },
    header: SelectPageHead,
    cell: ({ row }) => <SelectCell customer={row.original} />
  },
  {
    id: 'name',
    accessorFn: (customer) => customer.name,
    header: '고객',
    meta: { headClassName: cn(HEAD, 'w-30'), cellClassName: cn(CELL, 'whitespace-normal') },
    cell: ({ row }) => <NameCell customer={row.original} />
  },
  {
    id: 'state',
    header: '상태',
    enableSorting: false,
    meta: { headClassName: cn(HEAD, 'w-25'), cellClassName: CELL },
    cell: ({ row }) => <StateCell customer={row.original} />
  },
  {
    id: 'ends',
    accessorFn: (customer) => customer.pass.endsAt,
    header: '만료일',
    meta: { headClassName: cn(HEAD, 'w-27.5'), cellClassName: CELL },
    cell: ({ row }) => <ExpiryCell customer={row.original} />
  },
  {
    id: 'extend',
    header: '연장',
    enableSorting: false,
    meta: { headClassName: cn(HEAD, 'w-36'), cellClassName: cn(CELL, 'whitespace-normal') },
    cell: ({ row }) => <ActionCell customer={row.original} />
  },
  {
    id: 'slots',
    header: '사업장',
    enableSorting: false,
    meta: { headClassName: cn(HEAD, 'w-33.5'), cellClassName: CELL },
    cell: ({ row }) => <SlotCell customer={row.original} />
  },
  {
    id: 'areas',
    header: '맡은 지역',
    enableSorting: false,
    meta: {
      headClassName: cn(HEAD, 'w-27.5 @7xl/customers:w-40'),
      cellClassName: cn(CELL, 'whitespace-normal')
    },
    cell: ({ row }) => <AssignedAreaCell customer={row.original} />
  },
  {
    id: 'monthBids',
    header: '이번 달 넣은 공고',
    enableSorting: false,
    meta: {
      headClassName: cn(HEAD, 'w-0 @7xl/customers:w-35', WIDE_ONLY),
      cellClassName: cn(CELL, 'text-control tabular-nums', WIDE_ONLY)
    },
    cell: ({ row }) => `${row.original.monthBidCount}건`
  },
  {
    id: 'businesses',
    header: '상호와 사업자번호',
    enableSorting: false,
    meta: { headClassName: HEAD, cellClassName: cn(CELL, 'py-1') },
    cell: ({ row }) => <BusinessCell customer={row.original} />
  }
];
