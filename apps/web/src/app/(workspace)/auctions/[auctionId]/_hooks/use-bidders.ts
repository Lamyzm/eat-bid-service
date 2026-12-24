/** @module 책임: 이 학교 같은 품목에 넣은 업체들의 참여와 낙찰 횟수를 낙찰이 많은 순으로 돌려준다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries } from '@/api/organizations';

import type { ReadState } from '../_utils/read-state';
import { NO_BIDDERS, presentBidders, type SchoolBidders } from '../_utils/bidders';
import { useAuctionScope } from './use-auction-scope';

export function useBidders(): ReadState<SchoolBidders> {
  const read = useAuctionScope().reads.bidders;
  const query = useQuery({
    ...organizationQueries.bidders(read?.organizationId ?? '0', read?.query),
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
