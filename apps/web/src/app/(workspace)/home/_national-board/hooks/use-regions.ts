/** @module 책임: 공고지역별 오늘 건수를 읽고, 건수가 표지보다 뒤처졌으면 다시 읽는다. 접힌 칸과 펼친 판이 이 읽기 하나를 나눠 쓴다. */
'use client';

import { intakeQueries, type IntakeRegionsV1Response } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

/** 이 응답이 나온 build와 담은 결과 수집의 시각이다. */
export function regionsBuilt({
  meta: { asOf, lineage, collected }
}: IntakeRegionsV1Response): BuiltRead {
  return {
    asOf,
    builds: { notices: lineage.notices.buildId, results: lineage.results.buildId },
    resultsThrough: collected?.resultsThrough
  };
}

export function useRegions(): ReadState<IntakeRegionsV1Response> {
  return useBuildRead(intakeQueries.regions(), regionsBuilt);
}
