/**
 * @module 책임: 찾기 칸이 최근 찾은 것을 나눌 계정을 이미 읽힌 세션에서 얻는다(#1326).
 *
 * 답이 없거나 로그아웃했으면 `null`이라 누구의 기록도 보이지 않는다.
 */
'use client';

import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { watchedSession, watchSession } from '@/api/account';

function signedInPrincipal(client: QueryClient): string | null {
  const session = watchedSession(client);
  return session?.state === 'active' ? session.principalId : null;
}

export function useSearchAccount(): string | null {
  const client = useQueryClient();
  const subscribe = useCallback((changed: () => void) => watchSession(client, changed), [client]);
  return useSyncExternalStore(
    subscribe,
    () => signedInPrincipal(client),
    () => null
  );
}
