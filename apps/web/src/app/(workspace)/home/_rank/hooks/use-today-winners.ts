/** @module 책임: 오늘 나온 결과 전체의 낙찰 업체 순위를 읽고, 개찰 결과 갈래의 build가 바뀌면 다시 읽는다. 내 순위가 없는 계정에서만 부른다. */
'use client';

import { intakeQueries, type TodayWinnersRead } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

/** 이 응답이 나온 build다. */
export function winnersBuilt({ meta }: TodayWinnersRead): BuiltRead {
  return { asOf: meta.asOf, builds: { results: meta.lineage.buildId } };
}

export function useTodayWinners(): ReadState<TodayWinnersRead> {
  return useBuildRead(intakeQueries.winners(), winnersBuilt);
}
