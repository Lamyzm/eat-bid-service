/**
 * @module 책임: 이 계정이 확장으로 eaT에 연결한 적이 있는지 읽는다. 확장이 답하지 않을 때만 묻는다(`ask`). 읽는 중이거나 읽지 못했거나 계정을 모르면 `null`이다.
 * 연결했던 사람에게 확장이 없다고 말하지 않기 위해서다(#1438).
 */
'use client';

import { useQueries, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';

import {
  accountQueries,
  watchedSession,
  watchSession,
  type CurrentSessionV1Response,
  type MyReadinessV1Response
} from '@/api/account';

const nobody = () => undefined;
const ignore = () => () => undefined;

function useSignedInSession(ask: boolean): CurrentSessionV1Response | undefined {
  const client = useQueryClient();
  const subscribe = useCallback((changed: () => void) => watchSession(client, changed), [client]);
  return useSyncExternalStore(
    ask ? subscribe : ignore,
    ask ? () => watchedSession(client) : nobody,
    nobody
  );
}

function everConnected([read]: readonly { readonly data?: MyReadinessV1Response }[]) {
  return read?.data === undefined
    ? null
    : read.data.businesses.some(({ firstEatObservedAt }) => firstEatObservedAt !== null);
}

export function useConnectedBefore(ask: boolean): boolean | null {
  const session = useSignedInSession(ask);
  const signedIn = session?.state === 'active' ? [session] : [];
  return useQueries({
    queries: signedIn.map(({ principalId, workspace: { workspaceId } }) =>
      accountQueries.readiness({ principalId, workspaceId })
    ),
    combine: everConnected
  });
}
