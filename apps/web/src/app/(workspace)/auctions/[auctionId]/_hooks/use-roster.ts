/** @module 책임: 이 공고의 명단을 읽어 칸이 고를 상태로 돌려준다. 명단이 나오기 전에는 묻지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { auctionQueries } from '@/api/auctions';

import { mapRead, readOf, type ReadState } from '../_utils/read-state';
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
  if (opened === null) return { kind: 'pending' };
  return mapRead(readOf(query), (response) => presentRoster(response, opened, businesses));
}
