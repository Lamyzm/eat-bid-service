/**
 * @module 책임: 일괄 연장 띠의 폼 하나를 정의하고 일괄 연장 명령에 잇는다 — 기간·사유는 TanStack Form이, 보낸 묶음의 요청 id와 결과 표에
 * 쓸 이름은 이 hook이 갖는다(ADR 0023, #884). 같은 고른 묶음을 다시 보내면 같은 id라 서버가 이미 늘린 고객을 건너뛴다.
 */
'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  bulkExtendAccountPasses,
  operatorQueryKeys,
  type AccountPassGrantReason,
  type OperatorCustomerSummary
} from '@/api/operator';
import { useAppForm } from '@/shared/ui/form';
import { notifyFailure } from '@/shared/ui/notify';

export interface BulkExtendValues {
  readonly months: string;
  /** 사유는 기본값 없이 늘 고른다(admin-area §3). */
  readonly reason: AccountPassGrantReason | null;
}

const DEFAULTS: BulkExtendValues = { months: '3', reason: null };

export function useBulkExtendForm(input: {
  readonly selected: readonly OperatorCustomerSummary[];
  /** 저장된 바로 뒤, 목록을 다시 읽기 전에 연장한 고객 번호를 알린다. */
  readonly onExtended?: (workspaceIds: readonly string[]) => void;
}) {
  const client = useQueryClient();
  const router = useRouter();
  // 같은 고른 묶음을 다시 보내면 같은 id다 — 서버가 이미 늘린 고객을 건너뛰고 실패한 고객만 다시 한다. 묶음이 바뀌면 새 id다.
  const [request, setRequest] = useState<{ readonly key: string; readonly id: string } | null>(
    null
  );
  // 결과 표의 이름은 보낸 순간의 고른 고객에서 읽는다. 결과 뒤 목록이 다시 읽혀도 이름이 남는다.
  const [sent, setSent] = useState<readonly OperatorCustomerSummary[]>([]);
  const bulk = useMutation({
    mutationFn: (command: {
      readonly requestId: string;
      readonly workspaceIds: readonly string[];
      readonly months: number;
      readonly reason: AccountPassGrantReason;
    }) => bulkExtendAccountPasses({ ...command, workspaceIds: [...command.workspaceIds] }),
    onSuccess: async (result) => {
      input.onExtended?.(
        result.items.filter((item) => item.kind === 'extended').map((item) => item.workspaceId)
      );
      await client.invalidateQueries({ queryKey: operatorQueryKeys.customers() });
      router.refresh();
    },
    onError: () =>
      notifyFailure('연장하지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: 'operator-bulk-extend' })
  });
  const form = useAppForm({
    defaultValues: DEFAULTS,
    onSubmit: ({ value }) => {
      // 사유가 없으면 단추가 꺼져 있다. 키보드로 낸 제출도 같은 판정으로 막는다.
      if (value.reason === null) return;
      const workspaceIds = input.selected.map((customer) => customer.workspaceId);
      const key = workspaceIds.toSorted().join(',');
      const requestId = request?.key === key ? request.id : crypto.randomUUID();
      setRequest({ key, id: requestId });
      setSent(input.selected);
      bulk.mutate({ requestId, workspaceIds, months: Number(value.months), reason: value.reason });
    }
  });
  return { form, bulk, sent };
}
