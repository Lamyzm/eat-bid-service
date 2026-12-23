/** @module 책임: 전국 개찰 수를 읽어 칸의 갈래로 바꾸고, 개찰 결과 갈래의 build가 바뀌면 다시 읽는다. */
'use client';

import { intakeQueries } from '@/api/intake';

import { useBuildRead } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { openingsView, type OpeningsView } from '../utils/present-openings';

export function useOpenings(): ReadState<OpeningsView> {
  const read = useBuildRead(intakeQueries.openings(), 'results');
  return read.kind === 'ready' ? { ...read, value: openingsView(read.value) } : read;
}
