/**
 * @module 책임: client 전역 context provider의 순서와 단일 소유권을 application 경계에 고정하고, 세션이 끝났을 때 화면 전체를 덮는
 * `page.sign-in` 자리를 한 번만 둔다.
 */
'use client';

import type { ReactNode } from 'react';

import { SignInRequiredGate } from '@/shared/ui/state-page-sign-in';
import { signInWithGoogle } from '@/shell/auth/auth-client';
import { loginRouteWithReturn } from '@/shell/auth/return-path';

import { QueryProvider } from './query-provider';

/**
 * 보던 주소로 돌아오게 Google 로그인을 바로 시작한다. provider로 넘어가지 못하면 로그인 화면으로 보낸다 — 거기서 실패 글과 다른
 * 로그인 방법을 보인다. 이 자리에서 실패 글을 새로 짓지 않는다.
 */
async function signInFromHere(): Promise<void> {
  const here = `${window.location.pathname}${window.location.search}`;
  try {
    await signInWithGoogle(here);
  } catch {
    window.location.assign(loginRouteWithReturn(here));
  }
}

export function AppProviders({ children }: { readonly children: ReactNode }) {
  return (
    <QueryProvider>
      {children}
      <SignInRequiredGate onSignIn={signInFromHere} />
    </QueryProvider>
  );
}
