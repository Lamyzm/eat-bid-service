/** @module 책임: 방금 뺀 업체를 빼기 전 차례로 다시 담는다. 내가 맡고 있던 업체면 다시 맡는다(#1689). */
'use client';

import {
  addOperatorCallListFirm,
  holdOperatorFirm,
  setOperatorCallListOrder
} from '@/api/operator-calls';
import { notifyFailure } from '@/shared/ui/notify';

import { useCallRefresh } from './use-call-refresh';
import { useFirmCommand } from './use-firm-command';

const TOAST = 'operator-restore-call-firm';
const FAILED = '다시 담지 못했어요. 업체 찾기에서 담아 주세요.';

export interface FirmToRestore {
  readonly supplierPartyId: string;
  /** 빼기 전의 차례다. 뺀 업체도 들어 있다. */
  readonly order: readonly string[];
  readonly mine: boolean;
}

export function useRestoreFirm() {
  const refresh = useCallRefresh();
  return useFirmCommand({
    mutationFn: async ({ supplierPartyId, order, mine }: FirmToRestore) => {
      // 조금 전까지 담겨 있던 업체라 지역·품목의 고객을 다시 묻지 않는다.
      const { kind } = await addOperatorCallListFirm(supplierPartyId, true);
      if (kind !== 'added') return 'refused';
      if (mine) await holdOperatorFirm(supplierPartyId);
      const saved = await setOperatorCallListOrder(order);
      return saved.kind === 'saved' ? 'restored' : 'at-end';
    },
    onSuccess: async (outcome, { supplierPartyId }) => {
      if (outcome === 'refused') notifyFailure(FAILED, { id: TOAST });
      if (outcome === 'at-end')
        notifyFailure('그사이 목록이 바뀌어 맨 뒤에 다시 담았어요', { id: TOAST });
      await refresh(supplierPartyId);
    },
    onError: (_error, { supplierPartyId }) => {
      void refresh(supplierPartyId);
      notifyFailure(FAILED, { id: TOAST });
    }
  });
}
