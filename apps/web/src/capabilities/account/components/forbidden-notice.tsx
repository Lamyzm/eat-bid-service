/**
 * @module 책임: 이 계정으로는 볼 수 없는 화면(HTTP 403)에 상태 사전의 `block.forbidden` 한 블록을 그리고, 로그아웃한 뒤 다른 계정으로
 * 로그인하는 길 하나를 둔다. 세 문구(권한 없음·운영자만·값 못 봄)로 갈라져 있던 것을 이 한 블록으로 모은다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { stateActionLabel } from '@/shared/lib/state-action';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { notifyFailure } from '@/shared/ui/notify';

import { signOutAndDiscardAccountCache } from '../use-account-session';

/**
 * 로그아웃 뒤 화면을 새로 받으면 업무 화면의 게이트가 로그인으로 보내고, 돌아올 주소로 지금 화면을 들고 간다. 그래서 로그인 화면으로
 * 직접 옮기지 않는다 — 다른 계정으로 들어온 뒤 같은 화면으로 돌아오게 하려는 것이다.
 */
export function ForbiddenNotice() {
  const client = useQueryClient();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function switchAccount() {
    setPending(true);
    try {
      await signOutAndDiscardAccountCache(client);
      router.refresh();
    } catch {
      notifyFailure(customerStateCopy('cell.sign-out-failed').title);
      setPending(false);
    }
  }

  return (
    <EmptyState
      title={customerStateCopy('block.forbidden').title}
      action={
        <Button variant='secondary' disabled={pending} onClick={() => void switchAccount()}>
          {stateActionLabel('block.forbidden', 'sign-in')}
        </Button>
      }
    />
  );
}
