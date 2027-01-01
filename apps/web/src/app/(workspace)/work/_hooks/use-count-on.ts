/** @module 책임: 표의 마감일 묶음 머리에 적을 그날의 공고 수를 준다. 이어 읽은 줄 수가 아니라 조건 전체에서 센 수다. */
'use client';

import { useCallback, useMemo } from 'react';

import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';

/** @param total 목록 전체의 수다. 시각까지 좁혔으면 날짜 막대의 수가 아니라 이것이 그 묶음의 수다. */
export function useCountOn(total: number): (day: string) => number | null {
  const summary = useNoticeSummary();
  const { search } = useNoticeSearch();
  const days =
    summary.kind === 'ready' && !summary.refreshing ? summary.value.facets.closingDays : null;
  const counts = useMemo(() => new Map(days?.map(({ day, count }) => [day, count])), [days]);
  return useCallback(
    (day) => (search.hour === null ? (counts.get(day) ?? null) : total),
    [counts, search.hour, total]
  );
}
