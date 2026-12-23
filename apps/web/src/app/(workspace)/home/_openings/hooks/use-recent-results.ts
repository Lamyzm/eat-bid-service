/** @module 책임: 오늘 나온 결과의 최근 줄을 고른 시도로 읽는다. 펼칠 때만 부르고, 시도를 바꾸는 동안에는 앞 목록을 돌려준다. */
'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';

import { intakeQueries, type RecentResultsRead } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

export function useRecentResults(sido: string | null): ReadState<RecentResultsRead> {
  return useBuildRead(useQuery(intakeQueries.recentResults(sido)), 'results');
}

/** 칸에 손이 가면 전국의 최근 결과를 미리 읽는다. */
export function usePrepareResults(): () => void {
  const client = useQueryClient();
  return useCallback(() => void client.prefetchQuery(intakeQueries.recentResults(null)), [client]);
}
