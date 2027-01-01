/**
 * @module 책임: 고른 조건의 분포나 달마다의 값 가운데 지금 보는 보기의 것만 읽는다. 조건을 바꾸는 동안 앞 그림을 남기고, 처음 펼칠 때는 접힌 칸이 받은 분포를 먼저
 * 보인다.
 */
'use client';

import { useCallback, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { analysisQueries } from '@/api/analysis';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useRoundsToNow } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-rounds-to-now';
import { readOf, type ReadState } from '@/app/(workspace)/auctions/[auctionId]/_utils/read-state';
import { NO_ROUNDS, roundsIn } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { presentMarket, type MarketShape } from '../utils/bars';
import { rangeOf, type MarketQuery, type RegionCondition } from '../utils/condition';
import { presentMonths, schoolWins, type MarketMonth } from '../utils/months';

export function useSpread(query: MarketQuery | null, below: string | null): ReadState<MarketShape> {
  const { market } = useAuctionScope().reads;
  const cache = useQueryClient();
  const options = analysisQueries.distribution(
    query === null ? null : { ...query, include: 'summary', ...(below === null ? {} : { below }) }
  );
  // 새 함수를 줄 때마다 조회가 임시 자료를 다시 만든다. 분포에는 함수가 들어 있어 늘 바뀐 값으로 보이고, 답을 기다리는 동안 끝없이 다시 그린다.
  const placeholderData = useCallback(
    (before: Parameters<typeof presentMarket>[0] | undefined) =>
      before ?? cache.getQueryData(analysisQueries.distribution(market).queryKey),
    [cache, market]
  );
  const read = useQuery({ ...options, placeholderData, select: presentMarket });
  return readOf(read);
}

export function useMonths(
  query: MarketQuery | null,
  condition: RegionCondition
): ReadState<readonly MarketMonth[]> {
  const read = useQuery(analysisQueries.monthly(query));
  // 이 학교 낙찰은 덧붙이는 점이라 못 읽어도 지역의 그림은 선다.
  const rounds = useRoundsToNow(query === null ? null : condition.items, NO_ROUNDS, roundsIn);
  const school = rounds.kind === 'ready' ? rounds.value : null;
  const today = useAuctionScope().reads.market?.to ?? null;
  const months = useMemo(
    () =>
      read.data === undefined || today === null
        ? null
        : presentMonths(
            read.data,
            school === null
              ? []
              : schoolWins(school, rangeOf(condition.period, today), condition.floorRate)
          ),
    [read.data, school, condition.period, condition.floorRate, today]
  );
  if (months === null)
    return read.isError
      ? { kind: 'failed', retry: () => void read.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value: months,
    refreshing: read.isPlaceholderData || (rounds.kind === 'ready' && rounds.refreshing)
  };
}
