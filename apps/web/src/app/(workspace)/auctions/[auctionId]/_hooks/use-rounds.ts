/** @module 책임: 이 학교의 같은 품목 지난 회차를 오래된 순으로 읽어 칸이 고를 상태로 돌려준다. */
'use client';

import { skipToken, useQuery } from '@tanstack/react-query';

import { organizationQueries } from '@/api/organizations';

import type { ReadState } from '../_utils/read-state';
import { presentRounds, type Round } from '../_utils/round';
import { useAuctionScope } from './use-auction-scope';

const NO_ROUNDS: readonly Round[] = [];

export function useRounds(): ReadState<readonly Round[]> {
  const read = useAuctionScope().reads.rounds;
  const options = organizationQueries.rounds(read?.organizationId ?? '0', read?.query);
  const query = useQuery({
    ...options,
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
