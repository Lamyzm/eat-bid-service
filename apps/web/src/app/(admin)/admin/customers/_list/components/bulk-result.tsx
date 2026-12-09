/** @module 책임: 일괄 연장의 고객마다 결과(연장·이미 연장·연장 못 함과 그 이유)를 표로 그린다(admin-area §7.2). */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { BulkAccountPassExtensionResult, OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table';

import { ToneTag } from '@/app/(admin)/admin/customers/_components/tone-tag';
import { expiryText, rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';

type Item = BulkAccountPassExtensionResult['items'][number];

function outcome(
  item: Item,
  today: Temporal.PlainDate
): { readonly ok: boolean; readonly text: string } {
  switch (item.kind) {
    case 'extended':
      return { ok: true, text: '연장함' };
    case 'already-extended':
      return { ok: true, text: '이미 연장함' };
    case 'rejected':
      return { ok: false, text: `연장 못 함 · ${rejectionText(item.rejection, today)}` };
    case 'not-found':
      return { ok: false, text: '연장 못 함 · 고객이 없어요' };
  }
}

interface BulkResultProps {
  readonly result: BulkAccountPassExtensionResult;
  readonly customers: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly today: Temporal.PlainDate;
  readonly onClose: () => void;
}

export function BulkResult({ result, customers, nameOf, today, onClose }: BulkResultProps) {
  const byId = new Map(customers.map((customer) => [customer.workspaceId, customer]));
  const done = result.items.filter((item) => outcome(item, today).ok).length;
  const failed = result.items.length - done;
  return (
    <section
      aria-labelledby='bulk-result-title'
      data-slot='bulk-result'
      className='max-w-read rounded-panel bg-panel'
    >
      <h2 id='bulk-result-title' className='px-3.5 pt-4 pb-1.5 text-body font-bold'>
        연장 결과
      </h2>
      <Table className='text-body'>
        <TableHeader>
          <TableRow>
            <TableHead scope='col'>고객</TableHead>
            <TableHead scope='col'>만료일</TableHead>
            <TableHead scope='col'>새 만료일</TableHead>
            <TableHead scope='col'>결과</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {result.items.map((item) => {
            const customer = byId.get(item.workspaceId);
            const shown = outcome(item, today);
            return (
              <TableRow key={item.workspaceId}>
                <TableCell className='font-bold'>
                  {customer === undefined ? `고객 ${item.workspaceId}` : nameOf(customer)}{' '}
                  <span className='text-label font-medium text-ink-3'>고객 {item.workspaceId}</span>
                </TableCell>
                <TableCell className='text-ink-3 tabular-nums'>
                  {item.kind === 'extended' ? expiryText(item.previousEndsAt, today) : '–'}
                </TableCell>
                <TableCell className='tabular-nums'>
                  {item.kind === 'extended' || item.kind === 'already-extended'
                    ? expiryText(item.endsAt, today)
                    : '–'}
                </TableCell>
                <TableCell>
                  <ToneTag tone={shown.ok ? 'brand' : 'danger'}>{shown.text}</ToneTag>
                  {shown.ok ? null : (
                    <Link
                      href={buildCustomerRoute(item.workspaceId)}
                      className='ms-2 text-label font-semibold text-brand-strong'
                    >
                      변경 이력 보기
                    </Link>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <div className='flex items-center justify-between gap-3 px-3.5 py-3 text-label text-ink-3'>
        <span>
          {done}곳 연장{failed === 0 ? '' : ` · ${failed}곳 연장 못 함`}
        </span>
        <Button variant='outline' size='sm' onClick={onClose}>
          닫기
        </Button>
      </div>
    </section>
  );
}
