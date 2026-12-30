/**
 * @module 책임: 기준 사업장의 `eatbid 추천`이 달마다 어느 방식과 같은지 읽는다. 처음 받기 전에는 `waiting`이고, 못 읽으면 모르는 것으로 두어 추천과 방식을 합치지 않는다.
 */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { resultBoardQueries } from '@/api/account';
import {
  selectedSourceOf,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';

import { UNKNOWN_SOURCE } from '../_utils/eatbid-value';
import { sourceScope } from '../_utils/first-reads';
import { useAuctionScope } from './use-auction-scope';

export interface ValueSource {
  readonly source: SelectedSource;
  readonly waiting: boolean;
}

/** @param businessId null이면 읽지 않는다. */
export function useValueSource(businessId: string | null): ValueSource {
  const { scope, notice, asOf } = useAuctionScope();
  const { data, isPending, isFetched, failureCount } = useQuery({
    ...resultBoardQueries.methods(scope, sourceScope(businessId ?? '0', notice, asOf), 'span'),
    ...(businessId === null ? { queryFn: skipToken } : {})
  });
  const response = data?.kind === 'methods' ? data.response : null;
  const source = useMemo(
    () => (response === null ? UNKNOWN_SOURCE : selectedSourceOf(response)),
    [response]
  );
  // 이름을 정하는 읽기라 한 번 실패하면 값을 더 기다리지 않는다. 실패한 뒤 다시 읽는 동안 `failureCount`는 0으로 돌아가므로, 끝난 적이 있는지도 본다. 다시 읽어 알게 되면 그때 합친다.
  const first = isPending && !isFetched && failureCount === 0;
  return { source, waiting: businessId !== null && first };
}
