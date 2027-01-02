/**
 * @module 책임: 업체를 전화할 곳에 담는다. 같은 지역·품목에 고객이 있으면 담지 않고 물을 것을 들고 있다가, 그래도 담겠다고 하면 확인한 것으로 다시
 * 보낸다(#1689).
 */
'use client';

import { useState } from 'react';

import {
  addOperatorCallListFirm,
  maxOperatorCallListFirms,
  type OperatorCallListAddOutcome
} from '@/api/operator-calls';
import { formatCount } from '@/shared/lib/number-format';
import { notifyFailure } from '@/shared/ui/notify';

import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useFirmCommand } from './use-firm-command';

const TOAST = 'operator-add-call-firm';

export interface FirmToAdd {
  readonly supplierPartyId: string;
  readonly name: string;
  /** `대전 김치류`처럼 업체가 주로 넣는 지역과 품목이다. */
  readonly placeText: string;
}

/** 그 업체의 지역·품목에 이미 고객이 있다. 담을지 사람이 고른다. */
export interface SeatTaken {
  readonly firm: FirmToAdd;
  readonly customers: Extract<OperatorCallListAddOutcome, { kind: 'seat-taken' }>['customers'];
}

export function useAddFirm() {
  const refresh = useCallRefresh();
  // 여러 곳을 이어서 담으면 물을 것도 여럿일 수 있다. 앞에서부터 하나씩 묻는다.
  const [asked, setAsked] = useState<readonly SeatTaken[]>([]);
  const answered = (id: string) =>
    setAsked((questions) => questions.filter(({ firm }) => firm.supplierPartyId !== id));
  const { sending, send } = useFirmCommand({
    mutationFn: ({ supplierPartyId, seatConfirmed }: FirmToAdd & { seatConfirmed: boolean }) =>
      addOperatorCallListFirm(supplierPartyId, seatConfirmed),
    onSuccess: async (outcome, { seatConfirmed: _confirmed, ...firm }) => {
      switch (outcome.kind) {
        case 'seat-taken':
          setAsked((questions) => [...questions, { firm, customers: outcome.customers }]);
          return;
        case 'declined':
          notifyFailure('전화하지 않을 업체라 담지 못했어요', { id: TOAST });
          break;
        case 'full':
          notifyFailure(
            `전화할 곳에는 ${formatCount(maxOperatorCallListFirms, '곳')}까지 담을 수 있어요`,
            { id: TOAST, description: '담은 업체를 뺀 뒤 다시 눌러 주세요.' }
          );
          break;
        case 'added':
          break;
      }
      await refresh(firm.supplierPartyId);
      answered(firm.supplierPartyId);
    },
    onError: (_error, { supplierPartyId }) => {
      void refresh(supplierPartyId);
      notifyFailure('전화할 곳에 담지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST });
    }
  });
  const taken = asked[0] ?? null;
  return {
    /** 담는 중인 업체들이다. */
    sending,
    taken,
    add: (firm: FirmToAdd) => send({ ...firm, seatConfirmed: false }),
    addAnyway: () => {
      if (taken !== null) void send({ ...taken.firm, seatConfirmed: true });
    },
    dismiss: () => {
      if (taken !== null) answered(taken.firm.supplierPartyId);
    }
  };
}
