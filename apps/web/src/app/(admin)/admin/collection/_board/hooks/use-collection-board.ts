/**
 * @module 책임: 수집 관제 보드를 브라우저 캐시로 다시 읽어 화면이 고를 상태 union으로 돌려준다. 첫 값은 서버가 읽은 답이다(#576).
 */
'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type CollectionBoardRead,
  type CollectionBoardV1Response
} from '@/api/operator';

import { pollIntervalOf } from '@/app/(admin)/admin/collection/_utils/poll-interval';

export type CollectionBoardState =
  | {
      readonly kind: 'board';
      readonly response: CollectionBoardV1Response;
      /** 다시 읽기가 실패해 화면이 마지막으로 읽은 값을 보이는 중이다. */
      readonly stale: boolean;
      readonly retry: () => void;
    }
  | { readonly kind: 'forbidden' };

/** 다시 읽는 동안 화면을 바꾸지 않는다 — 2.5초마다 깜빡이면 소음이다. 실패해도 값은 두고 굳었다는 표시만 더한다. */
export function useCollectionBoard(initial: CollectionBoardRead): CollectionBoardState {
  const query = useQuery({
    ...operatorQueries.collectionBoard(),
    initialData: initial,
    placeholderData: keepPreviousData,
    refetchInterval: (current) => {
      const read = current.state.data;
      return read?.kind === 'board' ? pollIntervalOf(read.response.sources) : false;
    }
  });
  const read = query.data ?? initial;
  if (read.kind === 'forbidden') return read;
  return {
    kind: 'board',
    response: read.response,
    stale: query.isError,
    retry: () => void query.refetch()
  };
}
