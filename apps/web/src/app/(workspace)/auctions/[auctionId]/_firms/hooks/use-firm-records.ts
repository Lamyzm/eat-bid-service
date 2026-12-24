/**
 * @module 책임: 펼친 업체 기록이 읽는 셋 — 고른 품목의 업체 횟수, 그 품목의 공고, 품목마다의 건수 — 을 하나로 묶는다. 업체 횟수는 오늘까지 센 것이라 공고도 이
 * 공고 앞에서 끊지 않고 오늘까지 읽는다. 두 건수의 범위가 다르면 분모가 어긋난다.
 */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries, type OrganizationRoundsRead } from '@/api/organizations';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useItemBidders } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-bidders';
import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import { itemsQuery, type ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import {
  joinReads,
  type ReadState
} from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { presentRounds, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { itemCounts, NO_COUNTS, type ItemCounts } from '../utils/item-counts';

const NO_ROUNDS: readonly Round[] = [];

export function useFirmRecords(
  items: readonly ItemPick[]
): ReadState<readonly [SchoolBidders, readonly [readonly Round[], ItemCounts]]> {
  return joinReads(
    useItemBidders(items),
    joinReads(
      useRoundsToNow(items, NO_ROUNDS, (found) =>
        found.kind === 'rounds' ? presentRounds(found.response) : NO_ROUNDS
      ),
      useRoundsToNow([], NO_COUNTS, (found) =>
        found.kind === 'rounds' ? itemCounts(found.response) : NO_COUNTS
      )
    )
  );
}

function useRoundsToNow<Value>(
  items: readonly ItemPick[],
  none: Value,
  select: (found: OrganizationRoundsRead) => Value
): ReadState<Value> {
  const read = useAuctionScope().reads.rounds;
  const query = useQuery({
    ...organizationQueries.rounds(read?.organizationId ?? '0', {
      period: '24m',
      ...itemsQuery(items)
    }),
    ...(read === null ? { queryFn: skipToken } : {}),
    select
  });
  if (read === null) return { kind: 'ready', value: none, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return { kind: 'ready', value: query.data, refreshing: query.isPlaceholderData };
}
