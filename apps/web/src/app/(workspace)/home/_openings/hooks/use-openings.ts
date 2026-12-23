/** @module 책임: 전국 개찰 수를 읽고, 개찰 결과 갈래의 build가 바뀌면 다시 읽는다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { intakeQueries, type IntakeOpeningsV1Response } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';

export function useOpenings(): ReadState<IntakeOpeningsV1Response> {
  return useBuildRead(useQuery(intakeQueries.openings()), 'results');
}
