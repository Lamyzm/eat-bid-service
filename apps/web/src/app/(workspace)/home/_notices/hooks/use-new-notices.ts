/** @module 책임: 오늘 올라온 공고의 최근 줄과 품목 수를 읽는다. 기본 칸은 거르지 않은 목록을 쓰고, 펼친 첫 목록도 같은 읽기를 나눠 쓴다. */
'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useDeferredValue } from 'react';

import {
  ALL_NOTICES,
  intakeQueries,
  type RecentNoticesInput,
  type RecentNoticesRead,
  type TodayItemCountsRead
} from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

/** 급히 치는 동안에는 앞 글로 두었다가 손이 느려지면 묻는다(머리 찾기 `use-head-search`와 같은 방식이다). */
export function useNewNotices(
  input: RecentNoticesInput = ALL_NOTICES
): ReadState<RecentNoticesRead> {
  const q = useDeferredValue(input.q);
  return useBuildRead(useQuery(intakeQueries.recentNotices({ ...input, q })), 'notices');
}

export function useItemCounts(): ReadState<TodayItemCountsRead> {
  return useBuildRead(useQuery(intakeQueries.itemCounts()), 'notices');
}

/** 칸에 손이 가면 품목 수를 미리 읽는다. 최근 목록은 기본 칸이 이미 읽었다. */
export function usePrepareItemCounts(): () => void {
  const client = useQueryClient();
  return useCallback(() => void client.prefetchQuery(intakeQueries.itemCounts()), [client]);
}
