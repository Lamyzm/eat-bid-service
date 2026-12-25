/**
 * @module 책임: 내 계정 머리 오른쪽에 지금 어느 Google 계정으로 들어왔는지(가린 메일)를 본문 크기로 보인다. 세션 답은 스스로 묻지 않고
 * 위 머리 계정 자리가 받은 것을 같이 읽는다(12-09 다른 계정 로그인 사고, PDR-0017 결정 2).
 */
'use client';

import { useSharedAccountSession } from '@/capabilities/account';
import { Skeleton } from '@/shared/ui/skeleton';

export function AccountLoginLabel() {
  const view = useSharedAccountSession();
  const session = view.session;
  const label =
    session === undefined || session.state === 'unauthenticated'
      ? null
      : (session.account.maskedEmail ?? session.account.displayName);
  if (session !== undefined && label === null) return null;
  if (session === undefined && view.error != null) return null;
  // 답을 기다리는 동안에도 같은 글줄(본문 크기)에 뼈대를 세워 머리 높이가 바뀌지 않게 한다.
  return (
    <span className='text-label text-ink-3'>
      로그인 계정{' '}
      <strong className='text-body font-semibold text-ink-1'>
        {label ?? <Skeleton className='inline-block h-4 w-36 align-middle' />}
      </strong>
    </span>
  );
}
