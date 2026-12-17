/**
 * @module 책임: 내 계정 머리 오른쪽에 지금 어느 Google 계정으로 들어왔는지(가린 메일)를 본문 크기로 보인다. 세션 답은 위 머리 계정 자리가 이미
 * 캐시에 놓은 것을 같이 읽는다(12-09 다른 계정 로그인 사고, PDR-0017 결정 2).
 */
'use client';

import { useAccountSession } from '@/capabilities/account';
import { Skeleton } from '@/shared/ui/skeleton';

export function AccountLoginLabel() {
  const view = useAccountSession();
  const session = view.session;
  if (session === undefined) {
    // 답을 기다리는 동안에도 같은 높이를 잡아 머리 아래 탭 줄이 밀리지 않게 한다.
    return view.error == null ? <Skeleton className='h-5 w-40' /> : null;
  }
  if (session.state === 'unauthenticated') return null;
  const label = session.account.maskedEmail ?? session.account.displayName;
  if (label === null) return null;
  return (
    <span className='font-normal'>
      로그인 계정 <strong className='text-body font-semibold text-ink-1'>{label}</strong>
    </span>
  );
}
