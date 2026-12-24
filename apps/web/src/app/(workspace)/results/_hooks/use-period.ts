/** @module 책임: 고른 기간을 주소(`m`)에서 읽고 바꾼다. 서버 왕복 없이 주소만 바꾸고, 방문 기록은 쌓지 않는다 — 뒤로 가기는 칸을 닫거나 앞 화면으로 간다. */
'use client';

import { useQueryState } from 'nuqs';
import { useCallback, useMemo } from 'react';

import type { ResultSpan } from '@/api/account';

import { boardSearchParsers } from '../_utils/board-search';
import { spanOf, withinToday, type Period } from '../_utils/period';
import { useBoardScope } from './use-board-scope';

export interface PickedPeriod {
  readonly period: Period;
  readonly span: ResultSpan;
  readonly pickPeriod: (period: Period) => void;
}

export function usePeriod(): PickedPeriod {
  const { thisMonth, landingMonth } = useBoardScope();
  const [found, setFound] = useQueryState('m', boardSearchParsers.m);
  const pickPeriod = useCallback((next: Period) => void setFound(next), [setFound]);
  return useMemo(() => {
    const period = withinToday(found ?? { kind: 'month', month: landingMonth }, thisMonth);
    return { period, span: spanOf(period, thisMonth), pickPeriod };
  }, [found, landingMonth, thisMonth, pickPeriod]);
}
