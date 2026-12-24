/** @module 책임: 고른 기간의 값 방식 집계(방식마다 낙찰과 비교한 공고)를 읽어 칸이 고를 상태로 돌려준다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { MyValueMethodWinsV1Response } from '@eatbid/contracts/api/v1/me';

import { resultBoardQueries } from '@/api/account';
import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';
import type { ReadState } from '@/app/(workspace)/results/_utils/read-state';

export function useMethodWins(): ReadState<MyValueMethodWinsV1Response> {
  const { owner, scope } = useResultScope();
  const state = useReadState(useQuery(resultBoardQueries.methods(owner, scope, 'span')));
  return state.kind === 'ready' ? { ...state, value: state.value.response } : state;
}
