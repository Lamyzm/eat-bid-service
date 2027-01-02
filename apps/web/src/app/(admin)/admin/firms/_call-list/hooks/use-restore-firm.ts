/** @module 책임: 방금 뺀 업체를 빼기 전 자리에 다시 담는다. 내가 맡고 있던 업체면 다시 맡는다(#1689). */
'use client';

import { addOperatorCallListFirm, holdOperatorFirm } from '@/api/operator-calls';
import { isMine, type Holder } from '@/app/(admin)/admin/firms/_call-firm/utils/call-standing';
import { notifyFailure } from '@/shared/ui/notify';

import { putBack } from '../utils/reorder';
import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useFirmCommand } from './use-firm-command';
import { useSaveOrder } from './use-save-order';

const TOAST = 'operator-restore-call-firm';
const FAILED = '다시 담지 못했어요. 업체 찾기에서 담아 주세요.';

export interface FirmToRestore {
  readonly supplierPartyId: string;
  /** 빼기 전의 차례다. 뺀 업체도 들어 있다. */
  readonly before: readonly string[];
  /** 빼기 전에 맡고 있던 사람이다. 빼면 맡은 것도 풀린다. */
  readonly holder: Holder;
}

export function useRestoreFirm() {
  const refresh = useCallRefresh();
  const saveOrder = useSaveOrder();
  return useFirmCommand({
    mutationFn: async ({ supplierPartyId: id, before, holder }: FirmToRestore) => {
      // 조금 전까지 담겨 있던 업체라 지역·품목의 고객을 다시 묻지 않는다.
      const { kind } = await addOperatorCallListFirm(id, true);
      if (kind !== 'added') return 'refused';
      try {
        if (isMine(holder)) await holdOperatorFirm(id);
        const placed = await saveOrder((current) => putBack(id, before, current));
        return placed ? 'restored' : 'added';
      } catch {
        // 업체는 이미 담겼다. 다시 담지 못했다고 하면 업체 찾기에서 또 찾는다.
        return 'added';
      }
    },
    onSuccess: async (outcome, { supplierPartyId }) => {
      if (outcome === 'refused') notifyFailure(FAILED, { id: TOAST });
      if (outcome === 'added')
        notifyFailure('다시 담았어요. 순서는 되돌리지 못했어요.', { id: TOAST });
      await refresh(supplierPartyId);
    },
    onError: (_error, { supplierPartyId }) => {
      void refresh(supplierPartyId);
      notifyFailure(FAILED, { id: TOAST });
    }
  });
}
