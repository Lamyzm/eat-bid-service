/** @module 책임: 이 공고의 명단을 읽어 칸이 고를 상태로 돌려준다. 명단이 나오기 전에는 묻지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { auctionQueries } from '@/api/auctions';

import type { ReadState } from '../_utils/read-state';
import { presentRoster, type RosterRow } from '../_utils/roster';
import { useAuctionScope } from './use-auction-scope';
import { useOutcome } from './use-outcome';
import { useStanding } from './use-standing';

export function useRoster(): ReadState<readonly RosterRow[]> {
  const { notice } = useAuctionScope();
  const { businesses } = useStanding();
  const outcome = useOutcome();
  const opened =
    outcome.kind === 'ready' && outcome.value.state === 'opened' ? outcome.value : null;
  const query = useQuery({
    ...auctionQueries.rosters([notice.auctionId]),
    enabled: opened !== null
  });
  if (query.data === undefined || opened === null)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value: presentRoster(query.data, opened, businesses),
    refreshing: false
  };
}
