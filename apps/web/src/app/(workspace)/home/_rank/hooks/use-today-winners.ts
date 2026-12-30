/** @module 책임: 오늘 나온 결과 전체의 낙찰 업체 순위를 읽고, 새 결과를 수집했으면 다시 읽는다. 내 순위가 없는 계정에서만 부른다. */
'use client';

import { intakeQueries, type TodayWinnersRead } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

/**
 * 이 응답이 나온 build다. 담은 결과 수집의 시각은 싣지 않아 읽은 시각을 대신 쓴다. 회차가 막 끝나는 몇 초 사이에 읽어 그 결과가 빠졌으면 다음 회차가 끝날 때 다시
 * 읽는다.
 */
export function winnersBuilt({ meta }: TodayWinnersRead): BuiltRead {
  return {
    asOf: meta.asOf,
    builds: { results: meta.lineage.buildId },
    resultsThrough: meta.asOf
  };
}

export function useTodayWinners(): ReadState<TodayWinnersRead> {
  return useBuildRead(intakeQueries.winners(), winnersBuilt);
}
