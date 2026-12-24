/** @module 책임: 이 학교에 넣은 업체들의 참여와 낙찰 횟수를 낙찰이 많은 순으로 돌려준다. 펼친 칸은 품목을 바꾸고 하한 이상 횟수까지 묻는다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries } from '@/api/organizations';

import type { ReadState } from '../_utils/read-state';
import { NO_BIDDERS, presentBidders, type SchoolBidders } from '../_utils/bidders';
import { itemsQuery, type ItemPick } from '../_utils/item-pick';
import { useAuctionScope } from './use-auction-scope';

type BiddersQuery = Parameters<typeof organizationQueries.bidders>[1];

/** 접힌 칸이 묻는 이 공고 품목의 업체다. */
export function useBidders(): ReadState<SchoolBidders> {
  return useBiddersBy(useAuctionScope().reads.bidders?.query);
}

export function useItemBidders(items: readonly ItemPick[]): ReadState<SchoolBidders> {
  return useBiddersBy({ period: '24m', ...itemsQuery(items), include: ['floor-split'] });
}

function useBiddersBy(asked: BiddersQuery): ReadState<SchoolBidders> {
  const read = useAuctionScope().reads.bidders;
  const query = useQuery({
    ...organizationQueries.bidders(read?.organizationId ?? '0', asked),
    ...(read === null ? { queryFn: skipToken } : {}),
    select: (found) => (found.kind === 'bidders' ? presentBidders(found.response) : NO_BIDDERS)
  });
  if (read === null) return { kind: 'ready', value: NO_BIDDERS, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return { kind: 'ready', value: query.data, refreshing: query.isPlaceholderData };
}
