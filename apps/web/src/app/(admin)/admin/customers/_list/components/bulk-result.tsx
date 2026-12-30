/**
 * @module 책임: 일괄 연장이 끝난 뒤 도구 줄 자리에 몇 명을 연장했는지와 그 고객들의 이름을 남기고, 연장하지 못한 고객은 까닭과 함께 아래에
 * 적는다(admin-area §7.2). 새 만료일은 목록의 자기 줄이 말한다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import { useEffect, useRef } from 'react';

import type { BulkAccountPassExtensionResult, OperatorCustomerSummary } from '@/api/operator';
import { buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';

import { bulkOutcomeOf } from '../utils/bulk-outcome';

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
  const nameById = (workspaceId: string) => names.get(workspaceId) ?? `고객 ${workspaceId}`;
  const { extended, already, failures } = bulkOutcomeOf(result, today);
  const alreadyText = already
    .map(({ workspaceId, expiry }) => `${nameById(workspaceId)} 만료일 ${expiry}`)
    .join(', ');
  return (
    <section aria-labelledby='bulk-result-title' data-slot='bulk-result' className='grid gap-2'>
      <div className='flex min-h-11 items-center gap-3'>
        <h2
          id='bulk-result-title'
          ref={told}
          tabIndex={-1}
          className='shrink-0 rounded-chip text-control font-bold'
        >
          {titleOf({ extended: extended.length, already: already.length })}
        </h2>
        {extended.length === 0 ? null : (
          <p className='min-w-0 text-table leading-snug break-keep text-ink-2'>
            {extended.map(nameById).join(', ')}
          </p>
        )}
        {already.length === 0 ? null : (
          <p className='min-w-0 text-table leading-snug break-keep text-ink-2'>
            {extended.length === 0 ? alreadyText : `이미 연장한 고객 · ${alreadyText}`}
          </p>
        )}
        {failures.length > 0 && extended.length + already.length > 0 ? (
          <span className='shrink-0 text-label font-semibold text-danger'>
            {failures.length}명은 연장하지 못했어요
          </span>
        ) : null}
        <Button type='button' variant='outline' className='ms-auto h-11 shrink-0' onClick={onClose}>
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
                {nameById(failure.workspaceId)}
              </Link>
              <span className='text-ink-2'>{failure.reason}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function titleOf({ extended, already }: { readonly extended: number; readonly already: number }) {
  if (extended > 0) return `${extended}명 연장했어요`;
  return already > 0 ? '이미 연장했어요' : '연장하지 못했어요';
}
