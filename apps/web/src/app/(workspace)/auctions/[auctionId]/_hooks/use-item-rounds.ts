/** @module 책임: 이 학교의 지난 회차를 고른 품목으로 읽어 칸이 고를 상태로 돌려준다. 처음 품목은 접힌 칸과 같은 열쇠라 다시 묻지 않는다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries } from '@/api/organizations';

import { itemsQuery, type ItemPick } from '../_utils/item-pick';
import type { ReadState } from '../_utils/read-state';
import { presentRounds, type Round } from '../_utils/round';
import { useAuctionScope } from './use-auction-scope';

const NO_ROUNDS: readonly Round[] = [];

/** 회차를 쓰지 않는 보기에서는 `items`에 null을 주어 묻지 않는다. */
export function useItemRounds(items: readonly ItemPick[] | null): ReadState<readonly Round[]> {
  const read = useAuctionScope().reads.rounds;
  const { items: _first, ...rest } = read?.query ?? {};
  const query = useQuery({
    ...organizationQueries.rounds(read?.organizationId ?? '0', {
      ...rest,
      ...itemsQuery(items ?? [])
    }),
    ...(read === null || items === null ? { queryFn: skipToken } : {}),
    select: (found) => (found.kind === 'rounds' ? presentRounds(found.response) : NO_ROUNDS)
  });
  if (read === null) return { kind: 'ready', value: NO_ROUNDS, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return { kind: 'ready', value: query.data, refreshing: query.isPlaceholderData };
}
