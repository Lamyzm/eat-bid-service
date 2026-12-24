/** @module 책임: 오늘 나온 결과 전체의 낙찰 업체 순위를 읽고, 개찰 결과 갈래의 build가 바뀌면 다시 읽는다. 내 순위가 없는 계정에서만 부른다. */
'use client';

import { intakeQueries, type TodayWinnersRead } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

/** 이 응답은 담은 결과 수집의 시각을 싣지 않는다. 읽은 때까지 끝난 수집은 모두 담았으므로 읽은 시각을 쓴다. */
export function useTodayWinners(): ReadState<TodayWinnersRead> {
  return useBuildRead(intakeQueries.winners(), ({ meta }) => ({
    asOf: meta.asOf,
    builds: { results: meta.lineage.buildId },
    resultsThrough: meta.asOf
  }));
}
