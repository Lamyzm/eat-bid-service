/**
 * @module 책임: 고른 묶음의 공고 목록을 쪽마다 이어 읽는다. 결과 화면과 같은 조회와 key라 서버가 넘긴 첫 쪽과 결과 화면에서 읽은 것을 함께 쓴다. 묶음이나 달,
 * 사업장을 바꾸는 동안에는 앞 목록이 그대로 있고 새로 읽는 중이라고 알린다.
 */
'use client';

import { keepPreviousData, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { resultBoardQueries } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { compareList, compareScope } from '../utils/compare-list';
import type { CompareGroupKey } from '../utils/compare-groups';
import { comparedAuction, type ComparedAuction } from '../utils/compared-auction';
import type { ReplayWins } from '../utils/present-missed';

export interface ComparedAuctions {
  readonly auctions: readonly ComparedAuction[];
  /** 다음 쪽이 없으면 null이다. */
  readonly more: {
    readonly load: () => void;
    readonly loading: boolean;
    /** 다음 쪽을 못 읽었다. 읽은 목록은 그대로 두고 단추 위에서 말한다. */
    readonly failed: boolean;
  } | null;
}

type Year = Pick<ReplayWins, 'fromMonth' | 'throughMonth'>;

/** @param month null이면 1년이다. */
export function useComparedAuctions(
  year: Year,
  group: CompareGroupKey,
  month: string | null = null
): ReadState<ComparedAuctions> {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const query = useInfiniteQuery({
    ...resultBoardQueries.auctions(scope, compareScope(picked, year, month), compareList(group)),
    // 결과 화면은 기간이 바뀌면 앞 목록을 지운다. 홈은 왼쪽의 두 숫자도 앞의 것을 흐리게 두므로 목록도 함께 기다린다.
    placeholderData: keepPreviousData
  });
  const { data, isError, isPlaceholderData, refetch } = query;
  const { fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  const auctions = useMemo(
    () =>
      data?.pages.flatMap((page) =>
        page.kind === 'auctions' ? page.response.rows.map(comparedAuction) : []
      ),
    [data]
  );
  if (auctions === undefined)
    return isError ? { kind: 'failed', retry: () => void refetch() } : { kind: 'pending' };
  // 화면을 연 뒤 사업장이 계정에서 빠졌다.
  if (data?.pages[0]?.kind !== 'auctions') return { kind: 'failed', retry: () => void refetch() };
  return {
    kind: 'ready',
    refreshing: isPlaceholderData,
    value: {
      auctions,
      more:
        hasNextPage && !isPlaceholderData
          ? {
              load: () => void fetchNextPage(),
              loading: isFetchingNextPage,
              failed: isFetchNextPageError
            }
          : null
    }
  };
}

/** 묶음 단추에 손이 가면 그 묶음을 미리 읽는다. */
export function usePrepareGroup(year: Year, month: string | null = null) {
  const client = useQueryClient();
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  return useCallback(
    (group: CompareGroupKey) =>
      void client.prefetchInfiniteQuery(
        resultBoardQueries.auctions(scope, compareScope(picked, year, month), compareList(group))
      ),
    [client, month, picked, scope, year]
  );
}
