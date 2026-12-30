/**
 * @module 책임: 수집 표지를 읽고, 결과를 담은 새 수집이 반영되면 개찰일 목록만 다시 읽는다. 그림은 건드리지 않는다 — 새 결과를 그림에 넣을지는 사용자가 단추로
 * 정한다(PDR-0040 결정 7).
 */
'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

import { myOpeningDayQueryKeys } from '@/api/account';
import { intakeQueries, type IntakeStatusV1Response } from '@/api/intake';
import { openingDayQueryKeys } from '@/api/opening-days';

import { useOpeningsScope } from './use-openings-scope';

/** 아직 못 읽었으면 null이다. 한 번 실패해도 앞서 읽은 표지는 버리지 않는다. */
export function useIntakeMarks(): IntakeStatusV1Response | null {
  const { owner } = useOpeningsScope();
  const client = useQueryClient();
  const marks = useQuery(intakeQueries.marks()).data ?? null;
  const mark =
    marks === null
      ? null
      : `${marks.visible.roundSummaryBuildId} ${marks.visible.resultsThrough ?? null}`;
  const read = useRef<string | null>(null);
  useEffect(() => {
    if (mark === null || mark === read.current) return;
    const first = read.current === null;
    read.current = mark;
    // 첫 표지는 목록과 함께 읽었다.
    if (first) return;
    void client.invalidateQueries({ queryKey: openingDayQueryKeys.list() });
    void client.invalidateQueries({ queryKey: [...myOpeningDayQueryKeys.root(owner), 'list'] });
  }, [mark, client, owner]);
  return marks;
}
