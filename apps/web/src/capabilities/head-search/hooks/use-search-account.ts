/**
 * @module 책임: 찾기 칸이 최근 찾은 것을 나눌 계정을 이미 읽힌 세션에서 얻는다(#1326).
 *
 * 세션을 새로 묻지 않는다. 묻고 계정 전환을 처리하는 주인은 계정 자리(`use-account-session`) 하나이고, 여기는 그 자리가 지금 보고 있는 조회의
 * 답을 캐시에서 읽기만 한다. 답이 없거나 로그아웃했으면 `null`이라 누구의 기록도 보이지 않는다.
 */
'use client';

import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import { accountQueries, type CurrentSessionV1Response } from '@/api/account';

function signedInPrincipal(client: QueryClient): string | null {
  const watched = client
    .getQueryCache()
    .findAll({ queryKey: accountQueries.sessionRoot(), type: 'active' })
    .at(0);
  if (watched === undefined) return null;
  const session = client.getQueryData<CurrentSessionV1Response>(watched.queryKey);
  return session?.state === 'active' ? session.principalId : null;
}

export function useSearchAccount(): string | null {
  const client = useQueryClient();
  const subscribe = useCallback(
    (changed: () => void) => client.getQueryCache().subscribe(changed),
    [client]
  );
  return useSyncExternalStore(
    subscribe,
    () => signedInPrincipal(client),
    () => null
  );
}
