/**
 * @module 책임: 값 방식 집계와 고른 방식의 공고 목록을 쪽을 이어 읽는다. 방식을 바꾸는 동안에는 앞 방식의 목록이 그대로 있고, 어느 방식의 목록인지는 응답이
 * 말한다 — 화면이 고른 이름을 앞 목록에 붙이지 않는다.
 */
'use client';

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type {
  MyValueMethodWinsV1Response,
  ValueMethod,
  ValueMethodMissedAuctionWire
} from '@eatbid/contracts/api/v1/me';
import { useCallback, useMemo } from 'react';

import { myHomeQueries } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

export interface MethodAuctions {
  readonly method: ValueMethod;
  readonly total: number;
  readonly auctions: readonly ValueMethodMissedAuctionWire[];
  /** 다음 쪽이 없으면 null이다. */
  readonly more: {
    readonly load: () => void;
    readonly loading: boolean;
    /** 다음 쪽을 못 읽었다. 읽은 목록은 그대로 두고 단추 위에서 말한다. */
    readonly failed: boolean;
  } | null;
}

export interface MethodsValue {
  readonly response: MyValueMethodWinsV1Response;
  readonly listed: MethodAuctions;
}

export function useMethods(method: ValueMethod): ReadState<MethodsValue> {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const query = useInfiniteQuery(myHomeQueries.methods(scope, picked, method));
  const pages = query.data?.pages;
  const read = useMemo(() => {
    const responses = (pages ?? []).flatMap((page) =>
      page.kind === 'methods' ? [page.response] : []
    );
    const [response] = responses;
    if (response?.missed === undefined) return null;
    return {
      response,
      method: response.missed.method,
      total: response.missed.total,
      auctions: responses.flatMap((entry) => entry.missed?.rows ?? [])
    };
  }, [pages]);
  if (read === null)
    return query.isError || pages !== undefined
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    // 방식만 바꾸는 동안에는 흐리지 않는다. 왼쪽 숫자는 네 방식이 한 응답에 있어 이미 맞고, 오른쪽 목록은 제목이 어느 방식인지 말한다.
    refreshing: query.isPlaceholderData && read.method === method,
    value: {
      response: read.response,
      listed: {
        method: read.method,
        total: read.total,
        auctions: read.auctions,
        more: query.hasNextPage
          ? {
              load: () => void query.fetchNextPage(),
              loading: query.isFetchingNextPage,
              failed: query.isFetchNextPageError
            }
          : null
      }
    }
  };
}

/** 칸이나 방식 줄에 손이 가면 미리 읽는다. */
export function usePrepareMethod(): (method: ValueMethod) => void {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const client = useQueryClient();
  return useCallback(
    (method) => void client.prefetchInfiniteQuery(myHomeQueries.methods(scope, picked, method)),
    [client, picked, scope]
  );
}
