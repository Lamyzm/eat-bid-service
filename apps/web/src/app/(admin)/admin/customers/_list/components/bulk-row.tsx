/**
 * @module 책임: 도구 줄 자리에 무엇을 둘지 고른다 — 일괄 연장의 결과, 고른 고객을 연장하는 줄, 둘 다 없으면 도구 줄(admin-area §7.2). 아래쪽 고객을
 * 고르는 동안에도 기간과 `연장`이 보이게 앞의 둘은 위 머리 아래에 붙는다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import type { ReactNode } from 'react';

import type { OperatorCustomerSummary } from '@/api/operator';

import type { BulkExtension } from '../hooks/use-bulk-extension';
import { BulkBar } from './bulk-bar';
import { BulkResult } from './bulk-result';

interface BulkRowProps {
  readonly bulk: BulkExtension;
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly today: Temporal.PlainDate;
  /** 연장할 고객이 없을 때 그 자리에 두는 도구 줄이다. */
  readonly children: ReactNode;
}

export function BulkRow({ bulk, nameOf, today, children }: BulkRowProps) {
  if (bulk.done === null && bulk.customers.length === 0) return children;
  return (
    <div className='sticky top-16 z-20 -my-2 bg-background py-2'>
      {bulk.done === null ? (
        <BulkBar
          customers={bulk.customers}
          unseen={bulk.unseen}
          nameOf={nameOf}
          pending={bulk.pending}
          failed={bulk.failed}
          takeFocus={bulk.returned}
          onSend={bulk.send}
          onCancel={bulk.cancel}
        />
      ) : (
        <BulkResult
          result={bulk.done.result}
          customers={bulk.done.customers}
          nameOf={nameOf}
          today={today}
          onClose={bulk.closeResult}
        />
      )}
    </div>
  );
}
