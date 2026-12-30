/**
 * @module 책임: 공고 여럿에 대한 기준 사업장의 방식별 값을 읽어 공고 번호로 찾는 꼴로 돌려준다. 공고를 바꾸는 동안 앞의 값을 남긴다 — 값은 공고 번호로 찾으므로 다른
 * 공고의 값으로 읽히지 않는다.
 */
'use client';

import { useMemo } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';

import { myAuctionQueries } from '@/api/account';

import { NO_VALUES, presentEatbidValues, type EatbidValues } from '../_utils/eatbid-value';
import { readOf, type ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';
import { useStanding } from './use-standing';
import { useValueSource } from './use-value-source';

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
  const asked = businessId !== null && auctionIds !== null && auctionIds.length > 0;
  const { source, waiting } = useValueSource(asked ? businessId : null);
  const response = query.data?.kind === 'values' ? query.data.response : null;
  // 이 값을 받아 그리는 표와 그림은 값이 그대로면 다시 그리지 않는다. 부를 때마다 새로 만들면 마우스가 지날 때마다 모두 다시 그린다.
  const values = useMemo(
    () => (response === null ? NO_VALUES : presentEatbidValues(response, businessId, source)),
    [response, businessId, source]
  );
  if (auctionIds !== null && (businessId === null || auctionIds.length === 0))
    return { kind: 'ready', value: NO_VALUES, refreshing: false };
  const read = readOf(query);
  if (auctionIds === null || read.kind !== 'ready')
    return read.kind === 'failed' ? read : { kind: 'pending' };
  if (response === null) return { ...read, value: NO_VALUES };
  // 사업장을 바꾼 직후의 앞 답에는 새 사업장이 없다. 없는 것을 `넣은 공고가 없다`로 읽지 않게 기다린다.
  if (read.refreshing && !response.businesses.some((entry) => entry.businessId === businessId))
    return { kind: 'pending' };
  // 이름과 줄 수가 뒤늦게 바뀌지 않게 추천의 방식을 함께 기다린다.
  if (waiting) return { kind: 'pending' };
  return { ...read, value: values };
}
