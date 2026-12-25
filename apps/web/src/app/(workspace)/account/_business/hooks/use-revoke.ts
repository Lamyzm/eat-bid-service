/** @module 책임: 사업장 빼기의 두 단계(누르기 → 한 번 더 누르기)와 명령을 가진다. 표 전체에서 한 줄만 확인을 기다린다. */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { revokeMyBusiness } from '@/api/account';

import { useRefreshBusinesses } from './use-refresh-businesses';

/** 더블클릭의 둘째 누름이 확인까지 누르지 않게, 확인을 물은 뒤 이만큼(ms)은 누름을 받지 않는다. */
const CONFIRM_AFTER = 500;

interface RevokeTarget {
  readonly businessId: string;
  readonly number: string;
}

export function useRevoke({ onStart }: { readonly onStart: () => void }) {
  const refresh = useRefreshBusinesses();
  const [askingId, setAskingId] = useState<string | null>(null);
  const pressedAt = useRef(0);
  const revoke = useMutation({
    mutationFn: ({ businessId }: RevokeTarget) => revokeMyBusiness({ businessId }),
    onMutate: onStart,
    onSuccess: refresh,
    onSettled: () => setAskingId(null)
  });
  return {
    /** 한 번 더 누르기를 기다리는 사업장이다. */
    askingId,
    pendingId: revoke.isPending ? revoke.variables.businessId : null,
    /** 방금 뺀 사업장의 번호다. 다른 줄을 물으면 거둔다. */
    removedNumber: revoke.isSuccess ? revoke.variables.number : null,
    failed: revoke.isError,
    /** `at`은 누른 때(`event.timeStamp`)다. */
    press: (target: RevokeTarget, at: number) => {
      // 빼는 중에 다른 줄을 물으면 앞 요청의 진행과 실패가 화면에서 사라진다.
      if (revoke.isPending) return;
      const sinceLast = at - pressedAt.current;
      pressedAt.current = at;
      if (askingId === target.businessId) {
        if (sinceLast >= CONFIRM_AFTER) revoke.mutate(target);
        return;
      }
      revoke.reset();
      setAskingId(target.businessId);
    },
    /** 단추를 떠나면 확인을 거둔다. 빼는 중에는 그대로 둔다. */
    cancel: () => {
      if (!revoke.isPending) setAskingId(null);
    }
  };
}
