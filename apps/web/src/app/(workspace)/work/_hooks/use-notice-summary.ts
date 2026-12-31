/** @module 책임: 지금 거름의 건수(칸마다 그 칸의 거름만 빼고 센 수)를 읽어 칸이 고를 상태 하나로 돌려준다. 다섯 칸이 같은 key를 쓰므로 요청은 하나다. */
'use client';

import { keepPreviousData, skipToken, useQuery } from '@tanstack/react-query';

import { useState } from 'react';

import { noticeQueries } from '@/api/auctions';

import { catalogInputOf, summaryInputOf } from '@/entities/open-notice/utils/notice-input';
import type { NoticeSummary } from '@/entities/open-notice/utils/notice-summary';
import type { ReadState } from '../_utils/read-state';
import { useNoticeFilter } from './use-notice-filter';

export function useNoticeSummary(): ReadState<NoticeSummary> {
  const state = useNoticeFilter();
  const read = state.kind === 'ready' ? state.value : null;
  const options = noticeQueries.summary(
    read === null ? catalogInputOf('') : summaryInputOf(read.filter, read.recentIds)
  );
  const query = useQuery({
    queryKey: options.queryKey,
    queryFn: read === null ? skipToken : options.queryFn,
    placeholderData: keepPreviousData
  });
  const counts = read !== null && (read.areas.ids.length === 0 || read.filter.search.areaUnknown);
  const [unknownCounted, setUnknownCounted] = useState(counts);
  // 앞 거름의 답을 보이는 동안에는 그 답을 물은 때의 뜻을 그대로 둔다.
  if (!query.isPlaceholderData && unknownCounted !== counts) setUnknownCounted(counts);
  if (state.kind !== 'ready') return state;
  const { data } = query;
  if (data?.facets === undefined)
    return query.isError
      ? { kind: 'failed', retry: () => void query.refetch() }
      : { kind: 'pending' };
  return {
    kind: 'ready',
    value: { ...state.value, total: data.totalCount, facets: data.facets, unknownCounted },
    refreshing: state.refreshing || query.isPlaceholderData
  };
}
