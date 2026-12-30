/** @module 책임: 놓쳤지만 `eatbid 추천`이면 낙찰인 공고 목록을 쪽을 이어 읽고, 같은 응답의 값 방식마다 숫자를 함께 낸다. 사업장을 바꾸는 동안에는 앞 목록이 그대로 있고 새로 읽는 중이라고 알린다. */
'use client';

import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { ValueMethodMissedAuctionWire } from '@eatbid/contracts/api/v1/me';
import { useCallback, useMemo } from 'react';

import { myHomeQueries } from '@/api/account';
import { selectedSourceOf } from '@/entities/value-method/utils/selected-source';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import type { MethodComparison } from '../utils/present-methods';

export interface MissedAuctions {
  /** 값 방식마다의 숫자다. 목록을 어디까지 읽었든 최근 1년 전체에서 센 것이다. */
  readonly methods: MethodComparison;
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

/** 칸의 숫자와 막대가 `eatbid 추천`의 것이라 목록도 같은 값의 것을 읽는다. */
function useMissedOptions() {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  return useMemo(() => myHomeQueries.methods(scope, picked, 'selected'), [picked, scope]);
}

export function useMissedAuctions(): ReadState<MissedAuctions> {
  const query = useInfiniteQuery(useMissedOptions());
  const { data } = query;
  const read = useMemo(() => {
    const responses = (data?.pages ?? []).flatMap((page) =>
      page.kind === 'methods' ? [page.response] : []
    );
    const [first] = responses;
    if (first?.missed === undefined) return null;
    return {
      methods: { methods: first.methods, source: selectedSourceOf(first) },
      total: first.missed.total,
      auctions: responses.flatMap(({ missed }) => missed?.rows ?? [])
    };
  }, [data]);
  if (read === null) {
    return query.isError || data !== undefined
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  }
  return {
    kind: 'ready',
    refreshing: query.isPlaceholderData,
    value: {
      ...read,
      more: query.hasNextPage
        ? {
            load: () => void query.fetchNextPage(),
            loading: query.isFetchingNextPage,
            failed: query.isFetchNextPageError
          }
        : null
    }
  };
}

/** 칸에 손이 가면 미리 읽는다. */
export function usePrepareMissedAuctions(): () => void {
  const client = useQueryClient();
  const options = useMissedOptions();
  return useCallback(() => void client.prefetchInfiniteQuery(options), [client, options]);
}
