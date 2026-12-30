/** @module 책임: 준비 상태를 묻지 않고 안다 — 서버가 준 첫 답에서 시작해, 내 계정이 다시 읽은 답이 캐시에 들어오면 그것을 따른다. */
'use client';

import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import {
  accountQueries,
  type MyReadinessV1Response,
  type PrivateWorkspaceScope
} from '@/api/account';

function readinessStore(
  client: QueryClient,
  scope: PrivateWorkspaceScope,
  initial: MyReadinessV1Response | undefined
) {
  const { queryKey } = accountQueries.readiness(scope);
  // 내 계정을 떠나고 캐시가 비워져도 마지막에 안 답을 지킨다. 서버의 첫 답으로 되돌아가면 끝난 일이 다시 남은 일로 보인다.
  let known = initial;
  return {
    subscribe: (changed: () => void) => client.getQueryCache().subscribe(changed),
    read: () => (known = client.getQueryData<MyReadinessV1Response>(queryKey) ?? known)
  };
}

/**
 * `useQuery`를 쓰지 않는다. 꺼 둔 조회라도 빈 항목을 먼저 만들고, `HydrationBoundary`는 이미 있는 항목에는 그린 뒤에야 자료를 넣는다. 그러면 내 계정의 첫
 * 그림이 서버가 보낸 것과 달라진다.
 */
export function useKnownReadiness(
  { principalId, workspaceId }: PrivateWorkspaceScope,
  initial: MyReadinessV1Response | undefined
): MyReadinessV1Response | undefined {
  const client = useQueryClient();
  const store = useMemo(
    () => readinessStore(client, { principalId, workspaceId }, initial),
    [client, principalId, workspaceId, initial]
  );
  return useSyncExternalStore(store.subscribe, store.read, () => initial);
}
