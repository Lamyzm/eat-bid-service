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
  readonly selected: readonly OperatorCustomerSummary[];
  readonly nameOf: (customer: OperatorCustomerSummary) => string;
  readonly today: Temporal.PlainDate;
  /** 결과를 닫고 돌아왔는지다. 누른 단추가 사라졌으므로 고른 고객이 있으면 연장 줄이 초점을 이어받는다. */
  readonly takeFocus: boolean;
  readonly onCancel: () => void;
  readonly onCloseResult: () => void;
  /** 연장할 고객이 없을 때 그 자리에 두는 도구 줄이다. */
  readonly children: ReactNode;
}

export function BulkRow({
  bulk,
  selected,
  nameOf,
  today,
  takeFocus,
  onCancel,
  onCloseResult,
  children
}: BulkRowProps) {
  // 보내는 동안과 보내지 못했을 때는 보낸 고객을 그대로 보인다. 그사이 조건을 바꿔 고른 것이 비어도 줄이 사라지지 않는다.
  const customers = bulk.pending || bulk.failed ? bulk.sent : selected;
  if (bulk.result === null && customers.length === 0) return children;
  return (
    <div className='sticky top-16 z-20 -my-2 bg-background py-2'>
      {bulk.result === null ? (
        <BulkBar
          customers={customers}
          nameOf={nameOf}
          pending={bulk.pending}
          failed={bulk.failed}
          takeFocus={takeFocus}
          onSend={(term) => bulk.send(customers, term)}
          onCancel={onCancel}
        />
      ) : (
        <BulkResult
          result={bulk.result}
          customers={bulk.sent}
          nameOf={nameOf}
          today={today}
          onClose={onCloseResult}
        />
      )}
    </div>
  );
}
