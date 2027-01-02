/** @module 책임: 업체를 내가 맡거나 다른 담당자에게서 넘겨받고, 그사이 달라져 맡지 못했으면 까닭을 알린다(#1689). */
'use client';

import { holdOperatorFirm } from '@/api/operator-calls';
import { notifyFailure } from '@/shared/ui/notify';

import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useFirmCommand } from './use-firm-command';

const TOAST = 'operator-hold-firm';

export function useHoldFirm() {
  const refresh = useCallRefresh();
  return useFirmCommand({
    mutationFn: ({ supplierPartyId }: { readonly supplierPartyId: string }) =>
      holdOperatorFirm(supplierPartyId),
    onSuccess: async (outcome, { supplierPartyId }) => {
      if (outcome.kind === 'on-call') {
        notifyFailure('다른 담당자가 통화 중이라 맡지 못했어요', { id: TOAST });
      }
      if (outcome.kind === 'declined') {
        notifyFailure('전화하지 않을 업체라 맡지 못했어요', { id: TOAST });
      }
      await refresh(supplierPartyId);
    },
    onError: (_error, { supplierPartyId }) => {
      // 답만 잃고 맡았을 수 있다. 목록을 다시 읽어 실제 맡은 사람을 보인다.
      void refresh(supplierPartyId);
      notifyFailure('업체를 맡지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST });
    }
  });
}
