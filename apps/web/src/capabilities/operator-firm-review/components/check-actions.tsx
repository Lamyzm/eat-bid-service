/**
 * @module 책임: 다시 계산한 성적 칸의 누르는 것 둘 — 업체를 확인 대상으로 넣는 계산하기(실패·끝난 줄은 빼고 다시 넣는 다시 계산)와 계산
 * 중 상태를 다시 읽는 새로고침 — 의 명령 수명주기와 실패 알림을 소유한다(#444). 자동 새로 읽기 타이머는 두지 않는다.
 */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';

import {
  addValueCheckTarget,
  removeValueCheckTarget,
  type ValueCheckCommandResult
} from '@/api/operator';
import { LoadingButton } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { CHECK_REASON } from '../utils/present-check';

const NOTIFY_ID = 'value-check';

/** 거절 이유마다 운영자가 할 일을 한 문장으로 말한다. 이미 계산 중이면 실패가 아니라 그 상태를 다시 읽으면 된다. */
function rejectionText(result: ValueCheckCommandResult): string | null {
  if (result.kind !== 'rejected') return null;
  switch (result.rejection.reason) {
    case 'business-not-observed':
      return '이 사업자번호의 투찰 기록을 아직 못 찾았어요.';
    case 'business-evidence-conflict':
      return '이 사업자번호로 eaT에 업체가 둘 등록돼 있어 계산하지 못했어요.';
    case 'already-checking':
    case 'not-checking':
      return null;
  }
}

export function CheckButton({
  businessNumber,
  replaceTargetId = null,
  periodMonths,
  children
}: {
  readonly businessNumber: string;
  /** 다시 계산할 때 먼저 뺄 확인 대상 줄이다. 실패한 줄은 다시 집지 않아서 빼고 다시 넣는다. */
  readonly replaceTargetId?: string | null;
  /** 재생할 끝난 달 수다(#1041). 주지 않으면 서버가 지난 1년으로 넣는다. */
  readonly periodMonths?: 12 | 24 | 36;
  readonly children: string;
}) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const add = useMutation({
    mutationFn: async () => {
      if (replaceTargetId !== null) await removeValueCheckTarget(replaceTargetId);
      return await addValueCheckTarget(businessNumber, CHECK_REASON, periodMonths);
    },
    onSuccess: (result) => {
      const rejected = rejectionText(result);
      if (rejected !== null) notifyFailure(rejected, { id: NOTIFY_ID });
    },
    onError: () => notifyFailure('계산을 시작하지 못했어요.', { id: NOTIFY_ID }),
    // 빼기만 되고 넣기가 실패·거절돼도 칸은 이미 바뀌었다. 어느 쪽이든 서버 화면을 다시 받아 낡은 성적에 머물지 않게 한다.
    onSettled: () => startTransition(() => router.refresh())
  });
  return (
    <LoadingButton
      variant='secondary'
      size='sm'
      loading={add.isPending || refreshing}
      onClick={() => add.mutate()}
    >
      {children}
    </LoadingButton>
  );
}

/** 계산 중 상태를 서버 화면째 다시 받는다. 상태는 mart build 원장에서 오므로 브라우저가 따로 들고 있지 않는다. */
export function RefreshButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <LoadingButton
      variant='secondary'
      size='sm'
      loading={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      새로고침
    </LoadingButton>
  );
}
