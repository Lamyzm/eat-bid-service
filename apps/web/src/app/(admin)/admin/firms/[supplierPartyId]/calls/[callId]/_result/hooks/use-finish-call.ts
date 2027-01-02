/**
 * @module 책임: 통화 결과를 저장한 뒤 다음 업체의 통화나 전화할 곳으로 옮긴다. 결과를 남기지 않고 나가는 길도 같은 곳이 정해, 끝난 통화 화면에 머무르거나 뒤로
 * 가기로 돌아오지 않게 한다(#1693).
 */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import { operatorQueryKeys } from '@/api/operator';
import {
  leaveOperatorCall,
  recordOperatorCallResult,
  type RecordOperatorCallResultCommand
} from '@/api/operator-calls';
import { CALL_RESULT_TEXT } from '@/app/(admin)/admin/firms/_call-firm/utils/contact-text';
import type { FirmToAdd } from '@/app/(admin)/admin/firms/_call-list/hooks/use-add-firm';
import { useCallRefresh } from '@/app/(admin)/admin/firms/_hooks/use-call-refresh';
import { useStartCall } from '@/app/(admin)/admin/firms/_call-list/hooks/use-start-call';
import { useStillHere } from '@/app/(admin)/admin/firms/_hooks/use-still-here';
import { buildCallListRoute, CALL_LIST_ROUTE } from '@/routing/admin';
import { useSingleMutation } from '@/shared/lib/use-single-mutation';
import { notifyFailure } from '@/shared/ui/notify';

import type { AfterSave } from './use-result-form';

const TOAST = 'operator-finish-call';

/** 저장을 눌렀는데 저장되지 않은 까닭이다. `day-refused`는 그사이 전화하지 않을 업체가 돼 다시 연락할 날을 지운 것이다. */
export type NotSaved = 'failed' | 'day-refused';

interface Finish {
  readonly command: RecordOperatorCallResultCommand;
  readonly to: AfterSave;
  /** 이어서 전화할 업체다. 목록으로 가면 이 업체를 펼쳐 둔다. */
  readonly next: FirmToAdd | null;
  /** 통화하는 사이 전화하지 않을 업체로 표시돼 다시 연락할 날을 잡을 수 없다. */
  readonly onDayRefused: () => void;
}

interface FinishCallOptions {
  readonly callId: string;
  readonly supplierPartyId: string;
  readonly firmName: string;
}

export function useFinishCall({ callId, supplierPartyId, firmName }: FinishCallOptions) {
  const router = useRouter();
  const client = useQueryClient();
  const refresh = useCallRefresh();
  const nextCall = useStartCall();
  const [moving, startMoving] = useTransition();
  const isHere = useStillHere();
  const toList = (firm: string | null) => {
    if (!isHere()) return;
    startMoving(() => router.replace(firm === null ? CALL_LIST_ROUTE : buildCallListRoute(firm)));
  };
  /** 이 화면에서는 누른 단추 곁에 적는다. 떠난 뒤에는 볼 수 없으니 어느 업체의 통화인지와 함께 알림으로 알린다. */
  const tellIfAway = (description: string) => {
    if (isHere()) return;
    notifyFailure(`${firmName} 통화 결과를 저장하지 못했어요`, {
      id: TOAST,
      description
    });
  };
  const reread = () => {
    void refresh(supplierPartyId);
    void client.invalidateQueries({ queryKey: operatorQueryKeys.firm(supplierPartyId) });
    void client.invalidateQueries({ queryKey: operatorQueryKeys.firmNotes(supplierPartyId) });
    // 거절하거나 틀린 번호는 서버가 지운다. 업체 화면으로 돌아갔을 때 지운 번호가 먼저 보이지 않게 지금 읽는다.
    void client.invalidateQueries({
      queryKey: operatorQueryKeys.firmPhones(supplierPartyId),
      refetchType: 'all'
    });
  };

  const record = useSingleMutation({
    mutationFn: ({ command }: Finish) => recordOperatorCallResult(callId, command),
    onSuccess: async (outcome, { to, next, onDayRefused }) => {
      if (outcome.kind === 'declined') {
        onDayRefused();
        tellIfAway(
          '그사이 전화하지 않을 업체로 표시됐어요. 통화 화면으로 돌아가 확인한 뒤 다시 저장해 주세요.'
        );
        await refresh(supplierPartyId);
        return;
      }
      reread();
      if (outcome.kind === 'already-recorded') {
        notifyFailure('이미 결과를 저장한 통화예요', {
          id: TOAST,
          description: `저장된 결과: ${CALL_RESULT_TEXT[outcome.result]}`
        });
        toList(next?.supplierPartyId ?? null);
        return;
      }
      // 보지 않는 사이에 다음 통화를 시작하지 않는다.
      if (to === 'next-call' && next !== null && isHere()) {
        const started = await nextCall.start(next, 'replace');
        if (started?.kind === 'started') return;
        // 나머지 까닭은 시작하는 쪽이 알린다. 어느 쪽이든 그 업체를 펼친 목록에서 다시 고르게 한다.
        if (started?.kind === 'seat-taken') {
          notifyFailure('이미 고객이 있는 지역·품목이라 통화를 시작하지 않았어요', { id: TOAST });
        }
      }
      toList(next?.supplierPartyId ?? null);
    },
    onError: () => tellIfAway('통화 화면으로 돌아가 다시 저장해 주세요.')
  });

  const leave = useSingleMutation({
    mutationFn: () => leaveOperatorCall(callId),
    onSuccess: () => {
      void refresh(supplierPartyId);
      toList(supplierPartyId);
    },
    // 나가지 못하면 다른 담당자에게 계속 통화 중으로 보인다. 모르고 창을 떠나지 않게 이 화면에 남긴다.
    onError: () =>
      notifyFailure('통화 화면에서 나가지 못했어요. 잠시 뒤 다시 눌러 주세요.', { id: TOAST })
  });

  const notSaved = (): NotSaved | null => {
    if (record.isError) return 'failed';
    return record.data?.kind === 'declined' ? 'day-refused' : null;
  };

  return {
    notSaved: notSaved(),
    /** 저장을 누른 때부터 다음 화면이 그려질 때까지다. */
    saving: record.isPending || nextCall.starting || (moving && !leave.isSuccess),
    leaving: leave.isPending || (moving && leave.isSuccess),
    save: (finish: Finish) => record.mutate(finish),
    leave: () => leave.mutate()
  };
}
