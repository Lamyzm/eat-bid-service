/** @module 책임: 월별(이번 달까지 열두 달)이나 연도별(기록 전체)의 실제 낙찰과 방식마다의 낙찰을 함께 읽는다. 단위를 바꾸면 부르는 쪽이 새로 세워 앞 단위의 숫자가 섞이지 않는다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { resultBoardQueries } from '@/api/account';
import { useBoardScope } from '@/app/(workspace)/results/_hooks/use-board-scope';
import { usePickedBusinesses } from '@/app/(workspace)/results/_hooks/use-picked-businesses';
import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { recentSpan, spanOf } from '@/app/(workspace)/results/_utils/period';
import { bothRead, type ReadState } from '@/app/(workspace)/results/_utils/read-state';
import {
  trendCounts,
  trendSeries,
  type TrendCounts,
  type TrendSeries,
  type TrendUnit
} from '../utils/trend-series';

function useTrendScope(unit: TrendUnit) {
  const { owner, thisMonth } = useBoardScope();
  const { picked } = usePickedBusinesses();
  const scope = useMemo(
    () => ({
      ...(unit === 'month' ? recentSpan(thisMonth) : spanOf({ kind: 'all' }, thisMonth)),
      businessIds: picked
    }),
    [unit, thisMonth, picked]
  );
  return { owner, scope };
}

function useTrendPeriods(unit: TrendUnit) {
  const { owner, scope } = useTrendScope(unit);
  return useReadState(useQuery(resultBoardQueries.periods(owner, scope, 'months')));
}

/** 값 방식의 답을 기다리지 않는다. 월별의 것은 접은 칸이 이미 받아 두었다. */
export function useTrendCounts(unit: TrendUnit): ReadState<TrendCounts> {
  const state = useTrendPeriods(unit);
  if (state.kind !== 'ready') return state;
  return { ...state, value: trendCounts(unit, state.value.response) };
}

export function useTrendSeries(unit: TrendUnit): ReadState<TrendSeries> {
  const { owner, scope } = useTrendScope(unit);
  const periods = useTrendPeriods(unit);
  const methods = useReadState(
    useQuery(resultBoardQueries.methods(owner, scope, unit === 'month' ? 'span' : 'years'))
  );
  const state = bothRead(periods, methods);
  if (state.kind !== 'ready') return state;
  const [counted, replayed] = state.value;
  return { ...state, value: trendSeries(unit, counted.response, replayed.response) };
}
