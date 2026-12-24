/** @module 책임: 펼친 점 그림의 자료를 읽는다. 방식마다의 값이 오기 전에는 접은 칸이 이미 받은 내 값의 점으로 먼저 선다. */
'use client';

import { useQuery } from '@tanstack/react-query';

import { resultBoardQueries } from '@/api/account';

import { usePickedPeriods, type PeriodsState } from '@/app/(workspace)/results/_hooks/use-periods';
import { useReadState } from '@/app/(workspace)/results/_hooks/use-read-state';
import { useResultScope } from '@/app/(workspace)/results/_hooks/use-result-scope';

export function usePointPeriods(): PeriodsState {
  const { owner, scope } = useResultScope();
  const detailed = useReadState(useQuery(resultBoardQueries.periods(owner, scope, 'points')));
  const face = usePickedPeriods();
  if (detailed.kind === 'pending' && face.kind === 'ready') return face;
  return detailed.kind === 'ready' ? { ...detailed, value: detailed.value.response } : detailed;
}
