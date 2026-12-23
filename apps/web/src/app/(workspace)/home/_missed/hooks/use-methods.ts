/**
 * @module 책임: 값 방식 집계와 고른 방식의 공고 목록을 쪽을 이어 읽는다. 방식을 바꾸는 동안에는 앞 방식의 목록이 그대로 있고, 어느 방식의 목록인지는 응답이
 * 말한다 — 화면이 고른 이름을 앞 목록에 붙이지 않는다. 고른 방식을 못 읽어도 이미 받은 네 방식의
 * 숫자는 버리지 않는다.
 */
'use client';

import { useInfiniteQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import {
  VALUE_METHODS,
  type MyValueMethodWinsV1Response,
  type ValueMethod,
  type ValueMethodMissedAuctionWire
} from '@eatbid/contracts/api/v1/me';
import { useCallback, useMemo } from 'react';

import { myHomeQueries, type MyValueMethodWinsRead } from '@/api/account';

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

type MethodPages = InfiniteData<MyValueMethodWinsRead>;

function responsesOf(data: MethodPages | undefined): readonly MyValueMethodWinsV1Response[] {
  return (data?.pages ?? []).flatMap((page) => (page.kind === 'methods' ? [page.response] : []));
}

export interface MethodsRead {
  /**
   * 네 방식의 숫자다. 어느 방식의 목록을 물어도 같은 숫자가 오므로, 고른 방식을 못 읽어도 다른 방식을 읽으며 받은 것을 준다. 지금 사업장으로 읽은 것이
   * 하나도 없으면 null이다.
   */
  readonly response: MyValueMethodWinsV1Response | null;
  /** 사업장을 바꿔 네 방식의 숫자를 새로 읽는 중이다. 방식만 바꿀 때는 숫자가 이미 맞아 거짓이다. */
  readonly refreshing: boolean;
  /** 고른 방식의 값이면 낙찰인 공고다. 새로 읽는 동안에는 앞의 목록이 남고 `refreshing`이 참이다. */
  readonly listed: ReadState<MethodAuctions>;
}

export function useMethods(method: ValueMethod): MethodsRead {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const client = useQueryClient();
  const query = useInfiniteQuery(myHomeQueries.methods(scope, picked, method));
  const { data } = query;
  const read = useMemo(() => {
    const responses = responsesOf(data);
    const [response] = responses;
    if (response?.missed === undefined) return null;
    return {
      response,
      method: response.missed.method,
      total: response.missed.total,
      auctions: responses.flatMap((entry) => entry.missed?.rows ?? [])
    };
  }, [data]);
  if (read === null) {
    const [response = null] = VALUE_METHODS.flatMap((each) =>
      responsesOf(client.getQueryData(myHomeQueries.methods(scope, picked, each).queryKey))
    );
    return {
      response,
      refreshing: false,
      listed:
        query.isError || data !== undefined
          ? { kind: 'failed', retry: () => void query.refetch() }
          : { kind: 'pending' }
    };
  }
  return {
    response: read.response,
    refreshing: query.isPlaceholderData && read.method === method,
    listed: {
      kind: 'ready',
      refreshing: query.isPlaceholderData,
      value: {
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
