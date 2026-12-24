/**
 * @module 책임: 공고 여럿에 대한 기준 사업장의 방식별 값을 읽어 공고 번호로 찾는 꼴로 돌려준다. 공고를 바꾸는 동안 앞의 값을 남긴다 — 값은 공고 번호로 찾으므로 다른
 * 공고의 값으로 읽히지 않는다.
 */
'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { myAuctionQueries } from '@/api/account';

import { NO_VALUES, presentEatbidValues, type EatbidValues } from '../_utils/eatbid-value';
import type { ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';
import { useStanding } from './use-standing';

/** `null`이면 물을 공고를 아직 모른다. */
export function useValuesOf(auctionIds: readonly string[] | null): ReadState<EatbidValues> {
  const { scope } = useAuctionScope();
  const businessId = useStanding().standing?.businessId ?? null;
  const query = useQuery({
    ...myAuctionQueries.modelValues(scope, {
      businessIds: businessId === null ? [] : [businessId],
      auctionIds: auctionIds ?? []
    }),
    placeholderData: keepPreviousData
  });
  if (auctionIds !== null && (businessId === null || auctionIds.length === 0))
    return { kind: 'ready', value: NO_VALUES, refreshing: false };
  if (auctionIds === null || query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value:
      query.data.kind === 'values'
        ? presentEatbidValues(query.data.response, businessId)
        : NO_VALUES,
    refreshing: query.isPlaceholderData
  };
}
