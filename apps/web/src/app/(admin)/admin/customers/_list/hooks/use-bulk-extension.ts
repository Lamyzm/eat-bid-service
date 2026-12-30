/**
 * @module 책임: 일괄 연장 명령 하나를 보내고 그 결과를 든다(admin-area §7.2). 고른 고객과 따로 살아서, 보내는 동안이나 결과를 보는 동안
 * 거르기·정렬·쪽을 바꿔도 연장하지 못한 고객과 까닭이 닫을 때까지 남는다.
 */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import {
  bulkExtendAccountPasses,
  type AccountPassGrantReason,
  type BulkAccountPassExtensionResult,
  type OperatorCustomerSummary
} from '@/api/operator';
import { useCustomerRefresh } from '@/app/(admin)/admin/customers/_hooks/use-customer-refresh';

export interface BulkTerm {
  readonly months: number;
  readonly reason: AccountPassGrantReason;
}

export interface BulkExtension {
  readonly pending: boolean;
  /** 보내지 못했다. 다시 보내거나 닫을 때까지 남는다. */
  readonly failed: boolean;
  /** 보낸 순간의 고객이다. 목록이 다시 읽히거나 조건이 바뀌어도 결과가 이름으로 말한다. */
  readonly sent: readonly OperatorCustomerSummary[];
  readonly result: BulkAccountPassExtensionResult | null;
  readonly send: (customers: readonly OperatorCustomerSummary[], term: BulkTerm) => void;
  readonly close: () => void;
}

/** `onFinished`는 저장된 바로 뒤, 목록을 다시 읽기 전에 부른다. */
export function useBulkExtension(
  onFinished: (result: BulkAccountPassExtensionResult) => void
): BulkExtension {
  const { refresh } = useCustomerRefresh();
  // 보내다 끊긴 묶음을 다시 보내면 같은 id다. 서버가 이미 연장한 고객을 건너뛴다. 묶음이 바뀌거나 답을 받았으면 새 id다.
  const [request, setRequest] = useState<{ readonly key: string; readonly id: string } | null>(
    null
  );
  const [sent, setSent] = useState<readonly OperatorCustomerSummary[]>([]);
  const command = useMutation({
    mutationFn: bulkExtendAccountPasses,
    onSuccess: async (result) => {
      setRequest(null);
      onFinished(result);
      await refresh();
    }
  });
  const send = (customers: readonly OperatorCustomerSummary[], term: BulkTerm) => {
    const workspaceIds = customers.map((customer) => customer.workspaceId);
    const key = workspaceIds.toSorted().join(',');
    const requestId = request?.key === key ? request.id : crypto.randomUUID();
    setRequest({ key, id: requestId });
    setSent(customers);
    command.mutate({ requestId, workspaceIds, ...term });
  };
  return {
    pending: command.isPending,
    failed: command.isError,
    sent,
    result: command.data ?? null,
    send,
    close: command.reset
  };
}
