/**
 * @module 책임: 고객을 골라 한 번에 연장하는 흐름 하나를 든다 — 고른 고객, 보낸 묶음과 그 답, 줄을 닫은 뒤의 초점(admin-area §7.2). 이번에
 * 연장할 고객을 여기서만 정해, 자기 줄에서 이미 연장한 고객이 묶음에 남아 한 번 더 연장되지 않게 한다.
 */
'use client';

import { useState } from 'react';

import {
  bulkExtendAccountPasses,
  type AccountPassGrantReason,
  type OperatorCustomerSummary
} from '@/api/operator';
import { useCustomerRefresh } from '@/app/(admin)/admin/customers/_hooks/use-customer-refresh';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

import { isExtended } from '../utils/bulk-outcome';
import { useSelectedCustomers } from './use-selected-customers';
import { useViewState } from './use-view-state';

export interface BulkTerm {
  readonly months: number;
  readonly reason: AccountPassGrantReason;
}

interface BulkExtensionInput {
  /** 보는 조건이다. 바뀌면 고른 고객을 비운다. 보낸 묶음과 그 답은 닫을 때까지 남는다. */
  readonly viewKey: string;
  readonly rows: readonly OperatorCustomerSummary[];
  /** 저장된 바로 뒤, 목록을 다시 읽기 전에 연장한 고객을 알린다. */
  readonly onExtended: (workspaceIds: readonly string[]) => void;
}

export type BulkExtension = ReturnType<typeof useBulkExtension>;

export function useBulkExtension({ viewKey, rows, onExtended }: BulkExtensionInput) {
  const { refresh, reread } = useCustomerRefresh();
  const { selected, select } = useSelectedCustomers(viewKey, rows);
  const [returned, setReturned] = useViewState(viewKey, false);
  // 보낸 순간의 고객이다. 목록이 다시 읽히거나 조건이 바뀌어도 이름으로 말한다.
  const [sent, setSent] = useState<readonly OperatorCustomerSummary[]>([]);
  // 답을 받을 때까지 같은 id다. 답만 잃고 이미 연장된 고객은 묶음을 바꿔 다시 보내도 서버가 건너뛴다.
  const [requestId, setRequestId] = useState<string | null>(null);
  const command = useSingleMutation({
    mutationFn: bulkExtendAccountPasses,
    // 정말 보낸 요청의 id만 적는다. 버려진 둘째 누름의 id를 적으면 다시 시도가 새 요청이 되어 한 번 더 연장된다.
    onMutate: ({ requestId: sentId }) => setRequestId(sentId),
    onSuccess: async (result) => {
      setRequestId(null);
      onExtended(result.items.filter(isExtended).map(({ workspaceId }) => workspaceId));
      select(
        result.items.map(({ workspaceId }) => workspaceId),
        false
      );
      await refresh();
    },
    // 답만 잃었으면 이미 연장된 고객이 있다. 다시 읽어 새 만료일을 보인다. 단추는 기다리지 않고 풀어 준다.
    onError: () => void reread()
  });

  const failed = command.isError && sent.length > 0;
  // 보내는 동안과 보내지 못했을 때는 보낸 고객이다. 그사이 조건을 바꿔 고른 것이 비어도 줄이 사라지지 않는다.
  const customers = command.isPending || failed ? sent : selected;
  const picked = new Set(selected.map((customer) => customer.workspaceId));

  return {
    /** 이번에 연장할 고객이다. */
    customers,
    /** 고르기 칸이 켜진 고객이다. */
    picked,
    /** 연장할 고객인데 고르기 칸으로는 보이지 않는다. 보낸 뒤 조건을 바꾼 경우이고, 줄이 이름으로 말해야 누구를 다시 보내는지 안다. */
    unseen: customers.filter((customer) => !picked.has(customer.workspaceId)),
    pending: command.isPending,
    /** 보내지 못했다. 다시 보내거나 닫을 때까지 남는다. */
    failed,
    /** 끝난 묶음의 결과와 그때 보낸 고객이다. */
    done: command.data === undefined ? null : { result: command.data, customers: sent },
    /** 줄의 단추로 닫고 돌아왔다. 누른 단추가 사라졌으므로 그 자리에 온 줄이 초점을 이어받는다. 고르기 칸을 풀어 닫히면 초점은 그 칸에 남는다. */
    returned,
    /** 보내는 동안 그 고객의 줄에서 또 연장하지 못하게 한다. */
    isSending: (workspaceId: string) =>
      command.isPending && sent.some((customer) => customer.workspaceId === workspaceId),
    pick: (workspaceIds: readonly string[], checked: boolean) => {
      setReturned(() => false);
      // 보내지 못한 묶음을 두고 다시 고르면 고른 고객이 앞선다.
      if (failed) command.reset();
      select(workspaceIds, checked);
    },
    /** 자기 줄에서 연장이나 취소를 누른 고객을 뺀다. 초점은 누른 단추에 남는다. */
    drop: (workspaceId: string) => {
      setReturned(() => false);
      select([workspaceId], false);
      if (failed) setSent((previous) => previous.filter((row) => row.workspaceId !== workspaceId));
    },
    send: (term: BulkTerm) => {
      setSent(customers);
      command.mutate({
        requestId: requestId ?? crypto.randomUUID(),
        workspaceIds: customers.map((customer) => customer.workspaceId),
        ...term
      });
    },
    cancel: () => {
      setReturned(() => true);
      command.reset();
      select(
        selected.map((customer) => customer.workspaceId),
        false
      );
    },
    closeResult: () => {
      setReturned(() => true);
      command.reset();
    }
  };
}
