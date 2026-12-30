/** @module 책임: 지금 계정에서 나가 로그인 화면으로 가게 하는 단추를 소유한다. 이 계정으로 볼 수 없는 화면(state-words `block.forbidden`)과 이용 신청 상태 화면이 쓴다. */
'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { LoadingButton, type LoadingButtonProps } from '@/shared/ui/loading-button';
import { notifyFailure } from '@/shared/ui/notify';

import { signOutAndDiscardAccountCache } from '../use-account-session';

export function SwitchAccountButton({
  variant = 'outline',
  className
}: Pick<LoadingButtonProps, 'variant' | 'className'>) {
  const client = useQueryClient();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function switchAccount() {
    setPending(true);
    try {
      await signOutAndDiscardAccountCache(client);
      // 이전 계정으로 그린 화면과 router 상태를 남기지 않고 로그인 화면으로 간다.
      router.replace('/login');
      router.refresh();
    } catch {
      notifyFailure('로그아웃하지 못했어요.');
      setPending(false);
    }
  }

  return (
    <LoadingButton
      type='button'
      variant={variant}
      className={className}
      loading={pending}
      loadingLabel='로그아웃 중…'
      onClick={() => void switchAccount()}
    >
      다른 계정으로 로그인
    </LoadingButton>
  );
}
