/** @module 책임: 로그아웃 한 번 — 세션을 끊고 개인 캐시를 버린 뒤 화면을 새로 그리기, 실패 알림 — 을 계정 메뉴와 내 계정 화면에 똑같이 준다. */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { notifyFailure } from '@/shared/ui/notify';

import { isSignOutRejected, signOutAndDiscardAccountCache } from '../use-account-session';

export function useSignOut() {
  const client = useQueryClient();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    try {
      await signOutAndDiscardAccountCache(client);
      // 이전 계정으로 렌더된 RSC와 router 상태를 남기지 않는다.
      router.refresh();
    } catch (error) {
      // provider 호출이 실패했을 때만 로그아웃 자체가 안 됐다고 말한다. 그 뒤 단계의 실패는 로그아웃
      // 여부를 말해 주지 않으므로 확인하지 못했다고만 한다. 네트워크 실패도 세션 생존을 보장하지 않는다.
      const copy = customerStateCopy(
        isSignOutRejected(error) ? 'cell.sign-out-failed' : 'cell.sign-out-unconfirmed'
      );
      notifyFailure(
        copy.title,
        copy.detail.length > 0 ? { description: copy.detail.join(' ') } : undefined
      );
    } finally {
      setPending(false);
    }
  }
  return { signOut, pending };
}
