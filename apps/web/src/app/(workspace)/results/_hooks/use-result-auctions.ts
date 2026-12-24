/**
 * @module 책임: 결과 공고 목록을 쪽마다 이어 읽어 펼친 칸이 쓸 꼴(줄, 거름마다의 건수, 날짜마다의 수, 이어 읽기)로 돌려준다. 조건을 바꾸는 동안에는 앞 목록을 흐리게 두고
 * 이어 읽지 않는다 — 앞 조건의 다음 쪽이 새 목록에 섞이지 않는다.
 */
'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import type { MyResultAuctionsV1Response, ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { resultBoardQueries, type ResultAuctionList } from '@/api/account';

import type { ReadState } from '../_utils/read-state';
import { useReadState } from './use-read-state';
import { useResultScope } from './use-result-scope';

export interface MoreRead {
  readonly load: () => void;
  readonly state: 'idle' | 'loading' | 'failed';
}

export interface ListedAuctions {
  readonly rows: readonly ResultAuctionRowWire[];
  readonly counts: MyResultAuctionsV1Response['counts'];
  readonly compare: MyResultAuctionsV1Response['compare'];
  /** 날짜마다 거름을 따른 공고 수와 낙찰 수다. */
  readonly days: ReadonlyMap<string, { readonly auctions: number; readonly won: number }>;
  /** 더 읽을 쪽이 없으면 null이다. */
  readonly more: MoreRead | null;
}

export function useResultAuctions(
  list: ResultAuctionList,
  enabled = true
): ReadState<ListedAuctions> {
  const { owner, scope } = useResultScope();
  const query = useInfiniteQuery({
    ...resultBoardQueries.auctions(owner, scope, list),
    enabled
  });
  // 쓰는 칸만 꺼낸다. 통째로 펼치면 조회의 모든 변화에 다시 그린다.
  const { data, isError, isPlaceholderData, refetch } = query;
  const { fetchNextPage, hasNextPage, isFetchingNextPage, isFetchNextPageError } = query;
  const pages = data?.pages;
  const listed = useMemo(() => {
    const read = (pages ?? []).flatMap((page) => (page.kind === 'auctions' ? [page.response] : []));
    return {
      rows: read.flatMap(({ rows }) => rows),
      counts: read[0]?.counts,
      compare: read[0]?.compare,
      days: new Map(read.flatMap(({ days }) => days.map((day) => [day.day, day] as const)))
    };
  }, [pages]);
  const state = useReadState({ data: pages?.[0], isError, isPlaceholderData, refetch });
  if (state.kind !== 'ready') return state;
  return {
    ...state,
    value: {
      ...listed,
      more:
        hasNextPage && !state.refreshing
          ? {
              load: () => void fetchNextPage(),
              state: isFetchingNextPage ? 'loading' : isFetchNextPageError ? 'failed' : 'idle'
            }
          : null
    }
  };
}
