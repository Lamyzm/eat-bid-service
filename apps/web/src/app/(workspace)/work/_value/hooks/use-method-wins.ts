/** @module 책임: 값 방식마다의 지난 1년 성적을 홈과 같은 key로 읽는다. 홈에서 넘어온 사용자는 다시 받지 않는다. */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { myHomeQueries } from '@/api/account';

import { useNoticeScope } from '@/app/(workspace)/work/_hooks/use-notice-scope';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/work/_utils/read-state';

export function useMethodWins(): ReadState<MyValueMethodWinsV1Response> {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const query = useInfiniteQuery(myHomeQueries.methods(scope, picked, 'selected'));
  const [first] = query.data?.pages ?? [];
  if (first?.kind === 'methods')
    return { kind: 'ready', value: first.response, refreshing: query.isPlaceholderData };
  return query.isError || first !== undefined
    ? { kind: 'failed', retry: () => void query.refetch() }
    : { kind: 'pending' };
}
