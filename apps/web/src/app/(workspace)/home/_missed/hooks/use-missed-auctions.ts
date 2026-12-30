/**
 * @module 책임: 값 방식 집계 하나에서 펼친 놓쳤지만 칸의 두 가지 — 1년의 방식 비교와, 놓쳤지만 `eatbid 추천`이면 낙찰인 공고 목록 — 를 읽는다. 목록은 쪽을 이어
 * 읽고, 달을 고르면 그달만 읽는다. 사업장이나 달을 바꾸는 동안에는 앞 목록이 그대로 있고 새로 읽는 중이라고 알린다.
 */
'use client';

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type {
  MyValueMethodWinsV1Response,
  ValueMethodMissedAuctionWire
} from '@eatbid/contracts/api/v1/me';
import { useCallback, useMemo } from 'react';

import { myHomeQueries } from '@/api/account';
import { selectedSourceOf } from '@/entities/value-method/utils/selected-source';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import type { MethodComparison } from '../utils/present-methods';

export interface MissedAuctions {
  /** 지금 보이는 목록의 달이다. 새 달을 읽는 동안에는 앞 달이고, 1년의 목록이면 null이다. */
  readonly month: string | null;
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

/** 칸의 숫자와 막대가 `eatbid 추천`의 것이라 목록도 같은 값의 것을 읽는다. @param month null이면 1년이다. */
function useWinsOptions(month: string | null) {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  return useMemo(
    () => myHomeQueries.methods(scope, picked, 'selected', month),
    [month, picked, scope]
  );
}

function useWins(month: string | null) {
  const query = useInfiniteQuery(useWinsOptions(month));
  const { data } = query;
  const responses = useMemo(
    () => data?.pages.flatMap((page) => (page.kind === 'methods' ? [page.response] : [])) ?? [],
    [data]
  );
  return { query, responses };
}

type Wins = ReturnType<typeof useWins>;

function readState<Value>({ query }: Wins, value: Value | null): ReadState<Value> {
  if (value !== null) return { kind: 'ready', refreshing: query.isPlaceholderData, value };
  return query.isError || query.data !== undefined
    ? { kind: 'failed', retry: () => void query.refetch() }
    : { kind: 'pending' };
}

/** 값 방식마다의 1년과 달마다 숫자다. 달을 골라도 다시 읽지 않는다. */
export function useMethodComparison(): ReadState<MethodComparison> {
  const wins = useWins(null);
  const [first] = wins.responses;
  const comparison = useMemo(
    () =>
      first === undefined ? null : { methods: first.methods, source: selectedSourceOf(first) },
    [first]
  );
  return readState(wins, comparison);
}

/** @param month 고른 달이다. null이면 1년의 목록이다. */
export function useMissedAuctions(month: string | null): ReadState<MissedAuctions> {
  const wins = useWins(month);
  const { query, responses } = wins;
  const listed = useMemo(() => listedOf(responses), [responses]);
  return readState(
    wins,
    listed === null
      ? null
      : {
          ...listed,
          more: query.hasNextPage
            ? {
                load: () => void query.fetchNextPage(),
                loading: query.isFetchingNextPage,
                failed: query.isFetchNextPageError
              }
            : null
        }
  );
}

function listedOf(
  responses: readonly MyValueMethodWinsV1Response[]
): Omit<MissedAuctions, 'more'> | null {
  const [first] = responses;
  if (first?.missed === undefined) return null;
  return {
    month: first.fromMonth === first.throughMonth ? first.fromMonth : null,
    total: first.missed.total,
    auctions: responses.flatMap(({ missed }) => missed?.rows ?? [])
  };
}

/** 칸에 손이 가면 미리 읽는다. */
export function usePrepareMissedAuctions(): () => void {
  const client = useQueryClient();
  const options = useWinsOptions(null);
  return useCallback(() => void client.prefetchInfiniteQuery(options), [client, options]);
}
