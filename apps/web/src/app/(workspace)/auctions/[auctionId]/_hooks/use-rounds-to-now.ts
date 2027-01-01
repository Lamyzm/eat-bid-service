/**
 * @module 책임: 이 학교의 고른 품목 회차를 이 공고의 개찰과 무관하게 오늘까지 읽는다. 오늘까지 센 업체 횟수나 달마다의 지역 값과 나란히 놓는 자리에서 쓴다.
 */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries, type OrganizationRoundsRead } from '@/api/organizations';

import { itemsQuery, type ItemPick } from '../_utils/item-pick';
import { readOf, type ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';

/** 회차를 쓰지 않는 보기에서는 `items`에 null을 주어 묻지 않는다. `select`는 모듈에 둔 함수여야 한다(`roundsIn`과 같은 까닭). */
export function useRoundsToNow<Value>(
  items: readonly ItemPick[] | null,
  none: Value,
  select: (found: OrganizationRoundsRead) => Value
): ReadState<Value> {
  const read = useAuctionScope().reads.rounds;
  const query = useQuery({
    ...organizationQueries.rounds(read?.organizationId ?? '0', {
      period: '24m',
      ...itemsQuery(items ?? [])
    }),
    ...(read === null || items === null ? { queryFn: skipToken } : {}),
    select
  });
  if (read === null) return { kind: 'ready', value: none, refreshing: false };
  return readOf(query);
}
