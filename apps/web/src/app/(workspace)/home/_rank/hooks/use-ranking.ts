/**
 * @module 책임: 내가 넣은 공고의 낙찰 업체 순위를 읽어 칸이 고를 상태로 돌려준다. 기본 칸은 순위만, 펼친 칸은 달마다 누적까지 읽는다 — 누적은 무거워 펼칠
 * 때만 부른다.
 */
'use client';

import { useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import type {
  MyWinnerRankingV1Response,
  WinnerRankingCumulativeWire
} from '@eatbid/contracts/api/v1/me';
import { useCallback } from 'react';

import { myHomeQueries, type MyWinnerRankingRead } from '@/api/account';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

export interface RaceRanking {
  readonly response: MyWinnerRankingV1Response;
  readonly cumulative: WinnerRankingCumulativeWire;
}

function stateOf(query: UseQueryResult<MyWinnerRankingRead>): ReadState<MyWinnerRankingV1Response> {
  if (query.data?.kind === 'ranking')
    return { kind: 'ready', value: query.data.response, refreshing: query.isPlaceholderData };
  return query.isError || query.data !== undefined
    ? { kind: 'failed', retry: () => void query.refetch() }
    : { kind: 'pending' };
}

export function useRanking(): ReadState<MyWinnerRankingV1Response> {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  return stateOf(useQuery(myHomeQueries.ranking(scope, picked, false)));
}

export function useRaceRanking(): ReadState<RaceRanking> {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const query = useQuery(myHomeQueries.ranking(scope, picked, true));
  const state = stateOf(query);
  if (state.kind !== 'ready') return state;
  const { cumulative } = state.value;
  // 누적을 물었는데 싣지 않은 응답은 그릴 것이 없다. 빈 순위로 꾸미지 않고 다시 읽게 한다.
  return cumulative === undefined || cumulative.months.length === 0
    ? { kind: 'failed', retry: () => void query.refetch() }
    : { ...state, value: { response: state.value, cumulative } };
}

/** 칸에 손이 가면 누적을 미리 읽는다. */
export function usePrepareRace(): () => void {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const client = useQueryClient();
  return useCallback(
    () => void client.prefetchQuery(myHomeQueries.ranking(scope, picked, true)),
    [client, picked, scope]
  );
}
