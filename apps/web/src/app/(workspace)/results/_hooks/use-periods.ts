/** @module 책임: 기간 집계를 두 범위로 읽는다 — 고른 기간의 숫자와 점(`그달 낙찰`·`아깝게`), 이번 달까지 열두 달(`월별 낙찰`). 같은 범위를 쓰는 칸은 요청 하나를 함께 쓴다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import type { MyResultPeriodsV1Response } from '@eatbid/contracts/api/v1/me';
import { useMemo } from 'react';

import { resultBoardQueries } from '@/api/account';

import { recentSpan } from '../_utils/period';
import type { ReadState } from '../_utils/read-state';
import { useBoardScope } from './use-board-scope';
import { usePickedBusinesses } from './use-picked-businesses';
import { useReadState } from './use-read-state';
import { useResultScope } from './use-result-scope';

export type PeriodsState = ReadState<MyResultPeriodsV1Response>;

function responseOf(
  state: ReadState<{ readonly kind: 'periods'; readonly response: MyResultPeriodsV1Response }>
): PeriodsState {
  return state.kind === 'ready' ? { ...state, value: state.value.response } : state;
}

/** 고른 기간이다. */
export function usePickedPeriods(): PeriodsState {
  const { owner, scope } = useResultScope();
  return responseOf(useReadState(useQuery(resultBoardQueries.periods(owner, scope, 'face'))));
}

/** 이번 달까지 열두 달이다. 고른 기간이 바뀌어도 그대로다. */
export function useRecentPeriods(): PeriodsState {
  const { owner, thisMonth } = useBoardScope();
  const { picked } = usePickedBusinesses();
  const scope = useMemo(
    () => ({ ...recentSpan(thisMonth), businessIds: picked }),
    [thisMonth, picked]
  );
  return responseOf(useReadState(useQuery(resultBoardQueries.periods(owner, scope, 'months'))));
}
