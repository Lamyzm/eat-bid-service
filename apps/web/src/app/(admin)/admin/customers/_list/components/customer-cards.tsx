/**
 * @module 책임: 좁은 화면에서 고객 목록 한 쪽을 카드로 그린다 — 이름·상태·만료일, 사업장 칸, 사업장 두 곳과 나머지, 연장 단추. 표와 같은 칸
 * 부품을 쓴다. 여러 고객을 고르는 일괄 연장은 넓은 화면의 표에만 있다.
 */
'use client';

import Link from 'next/link';

import type { OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { ToneTag } from '@/shared/ui/tone-tag';

import { rowStateOf } from '../utils/present-row';
import { BusinessCells, BusinessGrid } from './business-cells';
import { NoteMatchText, RowExpiryText, shownName, type CustomerRowView } from './customer-columns';
import { ExtendButton } from './extend-button';
import { SlotCell } from './slot-cell';

export function CustomerCards({ view }: { readonly view: CustomerRowView }) {
  return (
    <ul aria-label='고객' className='grid divide-y divide-line px-4'>
      {view.items.map((customer) => (
        <li key={customer.workspaceId} className='grid gap-3 py-4'>
          <CustomerCard customer={customer} view={view} />
        </li>
      ))}
    </ul>
  );
}

function CustomerCard({
  customer,
  view
}: {
  readonly customer: OperatorCustomerSummary;
  readonly view: CustomerRowView;
}) {
  const state = rowStateOf(customer, view.today);
  const name = view.nameOf(customer);
  const match = view.matchOf(customer);
  const businesses = customer.businesses ?? [];
  const open = view.openId === customer.workspaceId;
  const panelId = `card-${customer.workspaceId}-businesses`;
  return (
    <>
      <div className='flex items-start gap-2'>
        <Link
          href={buildCustomerRoute(customer.workspaceId)}
          className='text-body leading-snug font-bold break-keep text-ink-1 hover:underline'
        >
          {shownName(customer, view.nameOf)}
        </Link>
        <ToneTag tone={state.tone}>{state.text}</ToneTag>
        <span className='ms-auto text-right whitespace-nowrap'>
          <RowExpiryText customer={customer} today={view.today} />
        </span>
      </div>
      <SlotCell customer={customer} />
      <BusinessCells
        businesses={businesses}
        nameOfWorkspace={view.nameOfWorkspace}
        customerName={name}
        open={open}
        panelId={panelId}
        onToggle={() => view.onToggle(customer.workspaceId)}
      />
      {match === null ? null : <NoteMatchText match={match} />}
      {open ? (
        <div className='rounded-control bg-surface p-4'>
          <BusinessGrid
            id={panelId}
            businesses={businesses}
            nameOfWorkspace={view.nameOfWorkspace}
            customerName={name}
          />
        </div>
      ) : null}
      <ExtendButton
        customer={customer}
        name={name}
        today={view.today}
        now={view.now}
        onExtended={(accountPass) => view.onExtended(customer, accountPass)}
      />
    </>
  );
}
