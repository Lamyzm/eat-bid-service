/**
 * @module 책임: 고른 사업장의 내 지역 다른 공고를 쪽으로 읽어 화면이 가를 `{ kind }` 하나(읽는 중·권한 없음·실패·목록)로 돌려주고,
 * 다음 쪽 펼치기를 함께 낸다. 첫 쪽은 RSC가 같은 key로 넘긴 것이다.
 */
'use client';

import type {
  MyAreaAwardRowWire,
  MyAreaAwardsV1Response
} from '@eatbid/contracts/api/v1/me';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myResultsQueries, type PrivateWorkspaceScope } from '@/api/account';

export type AreaAwardsRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'awards';
      readonly response: MyAreaAwardsV1Response;
      readonly rows: readonly MyAreaAwardRowWire[];
      readonly more: { readonly loading: boolean; readonly load: () => void } | null;
    };

export function useAreaAwards(
  scope: PrivateWorkspaceScope,
  businessIds: readonly string[],
  q: string | null
): AreaAwardsRead {
  const query = useInfiniteQuery(myResultsQueries.awards(scope, businessIds, q));
  const pages = query.data?.pages;
  const rows = useMemo(
    () => (pages ?? []).flatMap((page) => (page.kind === 'awards' ? page.response.rows : [])),
    [pages]
  );
  const first = pages?.[0];
  if (first === undefined) {
    if (query.isError) return { kind: 'failed', retry: () => void query.refetch() };
    return { kind: 'pending' };
  }
  if (first.kind === 'forbidden') return { kind: 'forbidden' };
  return {
    kind: 'awards',
    response: first.response,
    rows,
    more: query.hasNextPage
      ? { loading: query.isFetchingNextPage, load: () => void query.fetchNextPage() }
      : null
  };
}
