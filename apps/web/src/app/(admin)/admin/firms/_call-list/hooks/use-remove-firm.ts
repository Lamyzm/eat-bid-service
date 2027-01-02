/** @module 책임: 업체를 전화할 곳에서 빼고, 다른 담당자가 통화 중이라 빼지 못했으면 까닭을 알린다(#1689). */
'use client';

import { removeOperatorCallListFirm } from '@/api/operator-calls';
import { notifyFailure } from '@/shared/ui/notify';

import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useFirmCommand } from './use-firm-command';

const TOAST = 'operator-remove-call-firm';

export function useRemoveFirm() {
  const refresh = useCallRefresh();
  return useFirmCommand({
    mutationFn: ({ supplierPartyId }: { readonly supplierPartyId: string }) =>
      removeOperatorCallListFirm(supplierPartyId),
    onSuccess: async (outcome, { supplierPartyId }) => {
      if (outcome.kind === 'on-call') {
        notifyFailure('다른 담당자가 통화 중이라 빼지 못했어요', { id: TOAST });
      }
      await refresh(supplierPartyId);
    },
    onError: (_error, { supplierPartyId }) => {
      void refresh(supplierPartyId);
      notifyFailure('전화할 곳에서 빼지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST });
    }
  });
}
