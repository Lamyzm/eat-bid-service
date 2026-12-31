/**
 * @module 책임: 하루의 요약, 공고 목록, 공고마다의 값 상태를 읽어 한 벌로 준다. 목록은 쪽마다 이어 읽되 `MOST_PAGES`에서 멈춘다. 지역을 정하지 않은 새 계정은 하루에 전국
 * 수백 건이 걸리고, 그때는 서버가 센 시각별 수로 말한다.
 */
'use client';

import { skipToken, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { noticeQueries, type OpenAuction } from '@/api/auctions';

import { useRereadWhenBehind } from '@/app/(workspace)/home/_hooks/use-build-read';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import type { DayAhead, DayListRead, DayReads } from '../utils/day-count';
import { dayAhead, dayListInput, daySummaryInput, noticesBuilt } from '../utils/day-input';
import type { DayFilterOf } from './use-day-filter';
import { useNoticeFacts } from './use-notice-facts';
import { useNoticeReread } from './use-notice-reread';

const MOST_PAGES = 3;
const NO_NOTICES: readonly OpenAuction[] = [];

/** @param day null이면 묻지 않는다. */
function useDaySummary(filterOf: DayFilterOf | null, day: string | null): ReadState<DayAhead> {
  const filter = filterOf === null || day === null ? null : filterOf(day);
  const options = noticeQueries.day(filter === null ? null : daySummaryInput(filter));
  const { data, isError, refetch } = useQuery(options);
  const value = useMemo(
    () => (data === undefined || day === null ? null : dayAhead(day, data)),
    [data, day]
  );
  useRereadWhenBehind(options.queryKey, value?.built ?? null, useNoticeReread());
  if (value !== null) return { kind: 'ready', value, refreshing: false };
  return isError || data !== undefined
    ? { kind: 'failed', retry: () => void refetch() }
    : { kind: 'pending' };
}

/** @param day null이면 묻지 않는다. */
function useDayList(filterOf: DayFilterOf | null, day: string | null): ReadState<DayListRead> {
  const filter = filterOf === null || day === null ? null : filterOf(day);
  const options = noticeQueries.list(filter === null ? {} : dayListInput(filter));
  const { data, hasNextPage, isFetching, isError, fetchNextPage, refetch } = useInfiniteQuery({
    ...options,
    queryFn: filter === null ? skipToken : options.queryFn
  });
  const canRead = hasNextPage && !isFetching && !isError && (data?.pages.length ?? 0) < MOST_PAGES;
  useEffect(() => {
    if (canRead) void fetchNextPage();
  }, [canRead, fetchNextPage]);
  const value = useMemo((): DayListRead | null => {
    const first = data?.pages[0];
    if (data === undefined || first === undefined) return null;
    return {
      notices: data.pages.flatMap(({ auctions }) => auctions),
      isComplete: !hasNextPage,
      built: noticesBuilt(first)
    };
  }, [data, hasNextPage]);
  // 요약만 새로 읽히고 목록이 실패하면 목록만 옛 build에 남는다. 그때는 다음 표지에서 목록만 이어 읽는다.
  useRereadWhenBehind(options.queryKey, value?.built ?? null, refetch);
  if (filter === null) return { kind: 'pending' };
  if (value !== null) return { kind: 'ready', value, refreshing: false };
  return isError ? { kind: 'failed', retry: () => void refetch() } : { kind: 'pending' };
}

/** @param withNotices 거짓이면 요약만 읽는다. */
export function useDay(
  filterOf: DayFilterOf | null,
  day: string | null,
  withNotices: boolean
): ReadState<DayReads> {
  const summary = useDaySummary(filterOf, day);
  const list = useDayList(filterOf, withNotices ? day : null);
  const listed = list.kind === 'ready' ? list.value : null;
  const facts = useNoticeFacts(listed?.notices ?? NO_NOTICES);
  const ahead = summary.kind === 'ready' ? summary.value : null;
  const value = useMemo((): DayReads | null => {
    if (ahead === null) return null;
    if (!withNotices) return { ahead, listed: null };
    return listed === null || facts === null ? null : { ahead, listed: { ...listed, ...facts } };
  }, [ahead, withNotices, listed, facts]);
  if (value !== null) return { kind: 'ready', value, refreshing: false };
  const failed = [summary, list].filter((read) => read.kind === 'failed');
  return failed.length > 0
    ? { kind: 'failed', retry: () => failed.forEach(({ retry }) => retry()) }
    : { kind: 'pending' };
}
