/** @module 책임: 사업장 빼기의 두 단계(누르기 → 한 번 더 누르기)와 명령을 가진다. 표 전체에서 한 줄만 확인을 기다린다. */
'use client';

import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { revokeMyBusiness } from '@/api/account';

import { useRefreshBusinesses } from './use-refresh-businesses';

export function useRevoke() {
  const refresh = useRefreshBusinesses();
  const [askingId, setAskingId] = useState<string | null>(null);
  const revoke = useMutation({
    mutationFn: (businessId: string) => revokeMyBusiness({ businessId }),
    onSuccess: refresh,
    onSettled: () => setAskingId(null)
  });
  return {
    /** 한 번 더 누르기를 기다리는 사업장이다. */
    askingId,
    pendingId: revoke.isPending ? revoke.variables : null,
    failed: revoke.isError,
    press: (businessId: string) => {
      if (askingId === businessId) {
        revoke.mutate(businessId);
        return;
      }
      revoke.reset();
      setAskingId(businessId);
    },
    /** 단추를 떠나면 확인을 거둔다. 빼는 중에는 그대로 둔다. */
    cancel: () => {
      if (!revoke.isPending) setAskingId(null);
    }
  };
}
