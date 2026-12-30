/**
 * @module 책임: 일괄 연장이 끝난 뒤 도구 줄 자리에 몇 곳을 연장했는지 남기고, 연장하지 못한 고객만 까닭과 함께 아래에 적는다(admin-area §7.2).
 * 연장한 고객은 목록의 자기 줄이 새 만료일로 말한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

import type { BulkAccountPassExtensionResult, OperatorCustomerSummary } from '@/api/operator';
import { rejectionText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';

type Item = BulkAccountPassExtensionResult['items'][number];

/** 연장하지 못한 까닭이다. 연장했으면(같은 요청으로 이미 연장한 고객도) null이다. */
function failureText(item: Item, today: Temporal.PlainDate): string | null {
  switch (item.kind) {
    case 'extended':
    case 'already-extended':
      return null;
    case 'rejected':
      return rejectionText(item.rejection, today);
    case 'not-found':
      return '고객이 없어요';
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
  // 누른 `연장` 단추가 사라지므로 초점을 결과 글이 이어받는다.
  const told = useRef<HTMLHeadingElement>(null);
  useEffect(() => told.current?.focus(), []);
  const names = new Map(customers.map((customer) => [customer.workspaceId, nameOf(customer)]));
  const failures = result.items.flatMap((item) => {
    const reason = failureText(item, today);
    return reason === null ? [] : [{ workspaceId: item.workspaceId, reason }];
  });
  const done = result.items.length - failures.length;
  return (
    <section aria-labelledby='bulk-result-title' data-slot='bulk-result' className='grid gap-2'>
      <div className='flex min-h-11 items-center gap-3'>
        <h2
          id='bulk-result-title'
          ref={told}
          tabIndex={-1}
          className='rounded-chip text-control font-bold'
        >
          {done > 0 ? `${done}곳 연장했어요` : '연장하지 못했어요'}
        </h2>
        {failures.length > 0 && done > 0 ? (
          <span className='text-label font-semibold text-danger'>
            {failures.length}곳은 연장하지 못했어요
          </span>
        ) : null}
        <Button type='button' variant='outline' className='ms-auto h-11' onClick={onClose}>
          닫기
        </Button>
      </div>
      {failures.length === 0 ? null : (
        <ul className='grid gap-1 rounded-panel bg-danger-weak px-4 py-3 text-label'>
          {failures.map((failure) => (
            <li key={failure.workspaceId} className='flex flex-wrap gap-x-3'>
              <Link
                href={buildCustomerRoute(failure.workspaceId)}
                className='font-bold text-ink-1 underline-offset-4 hover:underline'
              >
                {names.get(failure.workspaceId) ?? `고객 ${failure.workspaceId}`}
              </Link>
              <span className='text-ink-2'>{failure.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
