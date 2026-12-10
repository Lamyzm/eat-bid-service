/**
 * @module 책임: 수집 모드 하나의 요약과 회차 이력을 브라우저 캐시로 다시 읽어 화면이 고를 상태 union으로 돌려준다(#576).
 */
'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type CollectionSourceDetailV1Response,
  type CollectionSourceRead
} from '@/api/operator';

export type CollectionSourceState =
  | {
      readonly kind: 'source';
      readonly response: CollectionSourceDetailV1Response;
      readonly stale: boolean;
      readonly retry: () => void;
    }
  | { readonly kind: 'not-found' }
  | { readonly kind: 'forbidden' };

export function useCollectionSource(
  collectionSourceId: string,
  initial: CollectionSourceRead
): CollectionSourceState {
  const query = useQuery({
    ...operatorQueries.collectionSource(collectionSourceId),
    initialData: initial,
    placeholderData: keepPreviousData
  });
  const read = query.data ?? initial;
  if (read.kind !== 'source') return read;
  return {
    kind: 'source',
    response: read.response,
    stale: query.isError,
    retry: () => void query.refetch()
  };
}
