/**
 * @module 책임: 지금 조건의 계정 장부를 쪽으로 읽어 화면이 가를 `{ kind }` 하나(읽는 중·권한 없음·실패·장부)로 돌려주고, 다음 쪽 펼치기를
 * 함께 낸다. 첫 쪽은 RSC가 같은 key로 넘긴 것이다.
 */
'use client';

import type {
  MyAuctionLedgerRowWire,
  MyAuctionLedgerV1Response
} from '@eatbid/contracts/api/v1/me';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import {
  myResultsQueries,
  type MyLedgerConditions,
  type PrivateWorkspaceScope
} from '@/api/account';

export type LedgerBoardRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'forbidden' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ledger';
      /** 첫 쪽 응답이다. 달 칩·결과 칩·근거는 쪽마다 같다. */
      readonly response: MyAuctionLedgerV1Response;
      /** 펼친 쪽의 줄을 모두 이은 것이다. 쪽이 늘 때마다 새 배열이다. */
      readonly rows: readonly MyAuctionLedgerRowWire[];
      readonly more: { readonly loading: boolean; readonly load: () => void } | null;
    };

export function useLedgerBoard(
  scope: PrivateWorkspaceScope,
  conditions: MyLedgerConditions
): LedgerBoardRead {
  const query = useInfiniteQuery(myResultsQueries.ledger(scope, conditions));
  const pages = query.data?.pages;
  const rows = useMemo(
    () => (pages ?? []).flatMap((page) => (page.kind === 'ledger' ? page.response.rows : [])),
    [pages]
  );
  const first = pages?.[0];
  if (first === undefined) {
    if (query.isError) return { kind: 'failed', retry: () => void query.refetch() };
    return { kind: 'pending' };
  }
  if (first.kind === 'forbidden') return { kind: 'forbidden' };
  return {
    kind: 'ledger',
    response: first.response,
    rows,
    more: query.hasNextPage
      ? { loading: query.isFetchingNextPage, load: () => void query.fetchNextPage() }
      : null
  };
}
