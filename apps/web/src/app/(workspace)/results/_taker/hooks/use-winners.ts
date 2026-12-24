/** @module 책임: 고른 기간의 낙찰 업체 순위를 읽는다. 업체 하나를 고르면 그 업체가 낙찰한 내 공고도 함께 읽는다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { MyWinnerRankingV1Response } from '@eatbid/contracts/api/v1/me';

import { resultBoardQueries } from '@/api/account';
import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import type { ReadState } from '@/app/(workspace)/results/_utils/read-state';

export function useWinners(winnerId: string | null = null): ReadState<MyWinnerRankingV1Response> {
  const { owner, scope } = useResultScope();
  const state = useReadState(useQuery(resultBoardQueries.winners(owner, scope, winnerId)));
  return state.kind === 'ready' ? { ...state, value: state.value.response } : state;
}
