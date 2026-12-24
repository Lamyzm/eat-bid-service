/**
 * @module 책임: 이 공고와 최근 회차에 대한 기준 사업장의 방식별 값을 읽어 공고 번호로 찾는 꼴로 돌려준다. 회차를 먼저 읽어야 물을 공고를 안다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { myAuctionQueries } from '@/api/account';

import { NO_VALUES, presentEatbidValues, type EatbidValues } from '../_utils/eatbid-value';
import { valuedAuctionIds } from '../_utils/first-reads';
import type { ReadState } from '../_utils/read-state';
import { useAuctionScope } from './use-auction-scope';
import { useOutcome } from './use-outcome';
import { useRounds } from './use-rounds';
import { useStanding } from './use-standing';

export function useEatbidValues(): ReadState<EatbidValues> {
  const { scope, notice } = useAuctionScope();
  const { standing } = useStanding();
  const outcome = useOutcome();
  const rounds = useRounds();
  const ready = outcome.kind === 'ready' && rounds.kind !== 'pending';
  const auctionIds = ready
    ? valuedAuctionIds(
        notice.auctionId,
        outcome.value.state === 'opened',
        rounds.kind === 'ready' ? rounds.value.toReversed().map(({ auctionId }) => auctionId) : []
      )
    : [];
  const businessId = standing?.businessId ?? null;
  const query = useQuery(
    myAuctionQueries.modelValues(scope, {
      businessIds: businessId === null ? [] : [businessId],
      auctionIds
    })
  );
  if (ready && (businessId === null || auctionIds.length === 0))
    return { kind: 'ready', value: NO_VALUES, refreshing: false };
  if (query.data === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value:
      query.data.kind === 'values'
        ? presentEatbidValues(query.data.response, businessId)
        : NO_VALUES,
    refreshing: false
  };
}
