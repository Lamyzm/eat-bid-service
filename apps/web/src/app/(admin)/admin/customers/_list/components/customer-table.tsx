/**
 * @module 책임: 고객 목록 한 쪽을 표로 그린다 — 고르기·고객 번호·이름과 입금자·로그인(가림)·사업장·이용권·만료일·이번 달 넣은 공고·연장
 * (admin-area §7 줄). 줄의 이름을 누르면 고객 화면이다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import { useState } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { Checkbox } from '@/shared/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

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

interface CustomerTableProps {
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
}

function BusinessCell({ customer }: { readonly customer: OperatorCustomerSummary }) {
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

export function CustomerTable(props: CustomerTableProps) {
  const { items, nameOf, extendedOf, matchOf, selected, onSelect, onSelectPage, today, now } =
    props;
  const pickedOnPage = items.filter((customer) => selected.has(customer.workspaceId)).length;
  // 이 화면에서 새 고객에서 뺀 줄과 그 시각이다. 다시 읽은 줄은 새 고객이 아니지만 누른 자리에 `확인함`을 남긴다(admin-area §5).
  const [dismissed, setDismissed] = useState<ReadonlyMap<string, string>>(new Map());
  return (
    <Table className='text-body' aria-label='고객'>
      <TableHeader>
        <TableRow className='hover:bg-transparent'>
          <TableHead scope='col' className='w-10 px-3'>
            <Checkbox
              aria-label='이 쪽 고객 모두 고르기'
              checked={items.length > 0 && pickedOnPage === items.length}
              indeterminate={pickedOnPage > 0 && pickedOnPage < items.length}
              onCheckedChange={(checked) => onSelectPage(checked)}
            />
          </TableHead>
          <TableHead scope='col' className='px-3 text-right text-label font-medium text-ink-3'>
            고객 번호
          </TableHead>
          <TableHead scope='col' className='px-3 text-label font-medium text-ink-3'>
            고객
          </TableHead>
          <TableHead scope='col' className='px-3 text-label font-medium text-ink-3'>
            로그인
          </TableHead>
          <TableHead scope='col' className='px-3 text-label font-medium text-ink-3'>
            사업장
          </TableHead>
          <TableHead scope='col' className='px-3 text-label font-medium text-ink-3'>
            이용권
          </TableHead>
          <TableHead scope='col' className='px-3 text-label font-medium text-ink-3'>
            만료일
          </TableHead>
          <TableHead scope='col' className='px-3 text-right text-label font-medium text-ink-3'>
            이번 달 넣은 공고
          </TableHead>
          <TableHead scope='col' className='px-3 text-label font-medium text-ink-3'>
            연장
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((customer) => {
          const name = nameOf(customer);
          const state = passStateLabel(customer.pass.state, customer.isNew);
          const extended = extendedOf(customer);
          const match = matchOf(customer);
          return (
            <TableRow
              key={customer.workspaceId}
              data-state={selected.has(customer.workspaceId) ? 'selected' : undefined}
              className={cn(
                // 고른 줄은 연한 파랑이라 회색 줄 단추가 배경에 묻히지 않는다(시안 ③).
                'h-14 border-line data-[state=selected]:bg-brand-weak/40',
                extended !== null && 'bg-brand-weak/40 shadow-[inset_3px_0_0_var(--color-brand)]',
                customer.isNew && 'bg-caution-weak/40'
              )}
            >
              <TableCell className='px-3'>
                <Checkbox
                  aria-label={`${name} 고르기`}
                  checked={selected.has(customer.workspaceId)}
                  onCheckedChange={(checked) => onSelect(customer.workspaceId, checked)}
                />
              </TableCell>
              <TableCell className='px-3 text-right text-ink-3 tabular-nums'>
                {customer.workspaceId}
              </TableCell>
              <TableCell className='px-3'>
                <Link
                  href={buildCustomerRoute(customer.workspaceId)}
                  className='font-bold text-ink-1 hover:underline'
                >
                  {name}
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
              </TableCell>
              <TableCell className='px-3 text-label text-ink-3'>
                {customer.loginEmails.length === 0
                  ? '–'
                  : customer.loginEmails.map(maskedEmail).join(', ')}
              </TableCell>
              <TableCell className='px-3'>
                <BusinessCell customer={customer} />
              </TableCell>
              <TableCell className='px-3'>
                <ToneTag tone={state.tone}>{state.text}</ToneTag>
              </TableCell>
              <TableCell className='px-3 text-label tabular-nums'>
                {customer.pass.endsAt === null ? '' : expiryText(customer.pass.endsAt, today)}
              </TableCell>
              <TableCell className='px-3 text-right tabular-nums'>
                {customer.monthBidCount}
              </TableCell>
              <TableCell className='px-3'>
                {/* 빼기는 연장 아래에 쌓는다 — 옆에 두면 이 칸이 넓어져 표가 더 넘친다. 1366 폭의 표 넘침 자체는 이 변경 전부터다(#701). */}
                <span className='flex flex-col items-start gap-2'>
                  <RowExtendCell
                    customer={customer}
                    label={name}
                    today={today}
                    now={now}
                    extended={extended}
                  />
                  {customer.isNew || dismissed.has(customer.workspaceId) ? (
                    <DismissNewCustomer
                      workspaceId={customer.workspaceId}
                      customerName={name}
                      dismissedAt={dismissed.get(customer.workspaceId) ?? null}
                      today={today}
                      fallbackFocusId='customers-title'
                      align='start'
                      onDismissed={(at) =>
                        setDismissed((current) => new Map(current).set(customer.workspaceId, at))
                      }
                    />
                  ) : null}
                </span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
