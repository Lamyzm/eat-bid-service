/** @module 책임: 사업장 빼기의 두 단계(누르기 → 한 번 더 누르기)와 명령을 가진다. 표 전체에서 한 줄만 확인을 기다린다. */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { revokeMyBusiness } from '@/api/account';

import type { AnnounceChange } from '../utils/business-change';
import { useRefreshBusinesses } from './use-refresh-businesses';

/** 더블클릭의 둘째 누름이 확인이나 다음 줄까지 누르지 않게, 확인을 물은 뒤와 줄이 빠진 뒤 이만큼(ms)은 누름을 받지 않는다. */
const SETTLE = 500;

interface RevokeTarget {
  readonly businessId: string;
  readonly businessNumber: string;
}

export function useRevoke(announce: AnnounceChange) {
  const refresh = useRefreshBusinesses();
  const [askingId, setAskingId] = useState<string | null>(null);
  const askedAt = useRef(0);
  // `isPending`은 다시 그린 뒤에야 바뀌어, 바로 이어진 누름이 명령을 한 번 더 보낸다.
  const sending = useRef(false);
  const settledAt = useRef(-SETTLE);
  const revoke = useMutation({
    mutationFn: ({ businessId }: RevokeTarget) => revokeMyBusiness({ businessId }),
    onMutate: () => announce(null),
    onSuccess: async (_data, { businessNumber }) => {
      // 줄이 사라진 뒤에 알려야 사라진 초점을 알림이 받는다.
      await refresh();
      announce({ kind: 'removed', businessNumber });
    },
    onError: () => announce({ kind: 'remove-failed' }),
    onSettled: () => {
      sending.current = false;
      settledAt.current = performance.now();
      setAskingId(null);
    }
  });
  return {
    /** 한 번 더 누르기를 기다리는 사업장이다. */
    askingId,
    pendingId: revoke.isPending ? revoke.variables.businessId : null,
    /** `at`은 누른 때(`event.timeStamp`)다. */
    press: (target: RevokeTarget, at: number) => {
      // 빼는 중에 다른 줄을 물으면 앞 요청의 진행이 화면에서 사라진다.
      if (sending.current || at - settledAt.current < SETTLE) return;
      if (askingId === target.businessId) {
        if (at - askedAt.current < SETTLE) return;
        sending.current = true;
        revoke.mutate(target);
        return;
      }
      announce(null);
      askedAt.current = at;
      setAskingId(target.businessId);
    },
    /** 단추를 떠나면 확인을 거둔다. 빼는 중에는 그대로 둔다. */
    cancel: () => {
      if (!sending.current) setAskingId(null);
    }
  };
}
