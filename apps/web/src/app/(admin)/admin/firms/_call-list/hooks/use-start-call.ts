/**
 * @module 책임: 업체와 통화를 시작하고 통화 화면으로 간다. 같은 지역·품목에 고객이 있으면 시작하지 않고 물을 것을 들고 있으며, 그사이 달라져 시작하지 못했으면
 * 까닭을 알린다(#1693).
 */
'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';

import {
  maxOperatorCallListFirms,
  startOperatorCall,
  type OperatorCallStartOutcome
} from '@/api/operator-calls';
import { useStillHere } from '@/app/(admin)/admin/firms/_hooks/use-still-here';
import { buildFirmCallRoute } from '@/routing/admin';
import { formatCount } from '@/shared/lib/number-format';
import { notifyFailure } from '@/shared/ui/notify';

import type { FirmToAdd, SeatTaken } from './use-add-firm';
import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useFirmCommand } from './use-firm-command';

const TOAST = 'operator-start-call';
const NOT_STARTED = '통화를 시작하지 못했어요';

type Refusal = Exclude<OperatorCallStartOutcome['kind'], 'started' | 'seat-taken'>;

const WHY: Readonly<Record<Refusal, { readonly title: string; readonly description?: string }>> = {
  declined: { title: `전화하지 않을 업체라 ${NOT_STARTED}` },
  'on-call': { title: `다른 담당자가 통화 중이라 ${NOT_STARTED}` },
  'held-by-other': {
    title: `다른 담당자가 맡은 업체라 ${NOT_STARTED}`,
    description: '업체를 넘겨받은 뒤 전화해 주세요.'
  },
  'no-phone': {
    title: `번호가 없어 ${NOT_STARTED}`,
    description: '업체 화면에서 번호를 적어 주세요.'
  },
  full: {
    title: `전화할 곳에는 ${formatCount(maxOperatorCallListFirms, '곳')}까지 담을 수 있어요`,
    description: '담은 업체를 뺀 뒤 다시 눌러 주세요.'
  }
};

/** `replace`는 통화 화면에서 다음 업체로 넘어갈 때다. 뒤로 가기가 끝난 통화로 돌아가지 않게 한다. */
type Move = 'push' | 'replace';

export function useStartCall() {
  const router = useRouter();
  const refresh = useCallRefresh();
  const isHere = useStillHere();
  const [taken, setTaken] = useState<SeatTaken | null>(null);
  const [moving, startMoving] = useTransition();
  const { sending, send } = useFirmCommand({
    mutationFn: (command: FirmToAdd & { readonly seatConfirmed: boolean; readonly move: Move }) =>
      startOperatorCall(command.supplierPartyId, command.seatConfirmed),
    onSuccess: async (outcome, { seatConfirmed: _confirmed, move, ...firm }) => {
      const { supplierPartyId } = firm;
      if (!isHere()) {
        // 시작한 통화는 내 통화로 남는다. 목록에서 이어서 열 수 있다.
        void refresh(supplierPartyId);
        return;
      }
      if (outcome.kind === 'seat-taken') {
        setTaken({ firm, customers: outcome.customers });
        return;
      }
      setTaken(null);
      if (outcome.kind === 'started') {
        startMoving(() => router[move](buildFirmCallRoute(supplierPartyId, outcome.callId)));
        // 시작하면 목록에 담기고 내가 맡는다. 돌아왔을 때 옛 목록이 보이지 않게 미리 다시 읽는다.
        void refresh(supplierPartyId);
        return;
      }
      const { title, description } = WHY[outcome.kind];
      notifyFailure(title, { id: TOAST, description });
      await refresh(supplierPartyId);
    },
    onError: (_error, { supplierPartyId }) => {
      // 답만 잃고 시작했을 수 있다. 다시 누르면 서버가 같은 통화를 돌려준다.
      void refresh(supplierPartyId);
      notifyFailure(`${NOT_STARTED}. 잠시 뒤 다시 눌러 주세요.`, { id: TOAST });
    }
  });
  return {
    /** 시작을 보낸 때부터 통화 화면이 그려질 때까지다. */
    starting: sending.size > 0 || moving,
    taken,
    start: (firm: FirmToAdd, move: Move = 'push') => send({ ...firm, seatConfirmed: false, move }),
    startAnyway: () => {
      if (taken !== null) void send({ ...taken.firm, seatConfirmed: true, move: 'push' });
    },
    dismiss: () => setTaken(null)
  };
}
