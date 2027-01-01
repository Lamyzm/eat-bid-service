/** @module 책임: 이 고객의 사업장 하나를 삭제하는 명령을 보내고, 삭제하면 확인 창을 닫고 알린 뒤 화면을 새로 읽는다(#473, #1683). */
'use client';

import { flushSync } from 'react-dom';

import { operatorQueries } from '@/api/operator';
import { useCustomerRefresh } from '@/app/(admin)/admin/customers/_hooks/use-customer-refresh';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';

export function useRevokeBusiness(input: {
  readonly workspaceId: string;
  readonly registeredBusinessId: string;
  readonly closeConfirm: () => void;
  readonly onRemoved: () => void;
}) {
  const { refresh } = useCustomerRefresh();
  return useSingleMutation({
    ...operatorQueries.revokeCustomerBusiness(input.workspaceId, input.registeredBusinessId),
    onSuccess: async () => {
      // 창이 열려 있는 동안에는 창이 초점을 되찾아 간다.
      flushSync(input.closeConfirm);
      input.onRemoved();
      await refresh();
    }
  });
}
