/** @module 책임: 공고지역별 오늘 건수를 읽고, 새 공고나 결과의 build가 바뀌면 다시 읽는다. 접힌 칸과 펼친 판이 이 읽기 하나를 나눠 쓴다. */
'use client';

import { intakeQueries, type IntakeRegionsV1Response } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

export function useRegions(): ReadState<IntakeRegionsV1Response> {
  return useBuildRead(intakeQueries.regions(), ({ meta }) => ({
    asOf: meta.asOf,
    builds: { notices: meta.lineage.notices.buildId, results: meta.lineage.results.buildId }
  }));
}
