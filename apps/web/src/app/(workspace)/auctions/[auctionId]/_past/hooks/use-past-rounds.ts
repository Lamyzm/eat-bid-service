/**
 * @module 책임: 펼친 지난 낙찰 칸의 회차 두 벌 — 고른 품목의 회차와 이 학교의 전체 품목 회차 — 을 읽는다. 품목별 건수와 비교할 공고는 전체에서 고른다. 처음 품목은
 * 접힌 칸과 같은 열쇠라 다시 묻지 않는다.
 */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries } from '@/api/organizations';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import {
  joinReads,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { presentRounds, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { ItemPick } from '../utils/past-view';

const NO_ROUNDS: readonly Round[] = [];
const ALL_ITEMS: readonly ItemPick[] = [];

function itemsQuery(items: readonly ItemPick[]) {
  const atoms = items.flatMap((item) => (item === 'unknown' ? [] : [item]));
  if (items.length === 0) return {};
  if (atoms.length === 0) return { itemUnknown: 'only' as const };
  return items.includes('unknown')
    ? { items: atoms, itemUnknown: 'include' as const }
    : { items: atoms };
}

function useItemRounds(items: readonly ItemPick[]): ReadState<readonly Round[]> {
  const read = useAuctionScope().reads.rounds;
  const { items: _first, ...rest } = read?.query ?? {};
  const query = useQuery({
    ...organizationQueries.rounds(read?.organizationId ?? '0', { ...rest, ...itemsQuery(items) }),
    ...(read === null ? { queryFn: skipToken } : {}),
    select: (found) => (found.kind === 'rounds' ? presentRounds(found.response) : NO_ROUNDS)
  });
  if (read === null) return { kind: 'ready', value: NO_ROUNDS, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return { kind: 'ready', value: query.data, refreshing: query.isPlaceholderData };
}

/** 앞이 고른 품목, 뒤가 전체 품목이다. */
export function usePastRounds(
  items: readonly ItemPick[]
): ReadState<readonly [readonly Round[], readonly Round[]]> {
  return joinReads(useItemRounds(items), useItemRounds(ALL_ITEMS));
}
