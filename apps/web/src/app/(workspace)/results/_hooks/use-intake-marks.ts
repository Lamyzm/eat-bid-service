/** @module 책임: 수집 표지(마지막 수집, 늦음, 화면이 읽는 build)를 결과 화면에 준다. 칸이 몇이든 조회는 하나이고, 탭이 숨으면 멈춘다(ADR 0129 결정 4). */
'use client';

import { useQuery } from '@tanstack/react-query';

import { intakeQueries, type IntakeStatusV1Response } from '@/api/intake';

/** 아직 못 읽었으면 null이다. 한 번 실패해도 앞서 읽은 표지는 버리지 않는다. */
export function useIntakeMarks(): IntakeStatusV1Response | null {
  return useQuery(intakeQueries.marks()).data ?? null;
}
