/**
 * @module 책임: 넣을 공고 화면을 처음 열었을 때와 같은 거름(최근 1년 넣은 지역과 품목)을 하루마다 만든다. 재료를 모르는 동안에는 거름이 없어 공고를 묻지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';
import { noticeQueries } from '@/api/auctions';
import { catalogInputOf, type NoticeFilter } from '@/entities/open-notice/utils/notice-input';

import { useHomeScope } from '@/app/(workspace)/home/_hooks/use-home-scope';
import { usePickedBusinesses } from '@/app/(workspace)/home/_hooks/use-picked-businesses';
import type { ReadState } from '@/app/(workspace)/home/_utils/read-state';
import { dayFilter } from '../utils/day-input';

export type DayFilterOf = (day: string) => NoticeFilter;

export function useDayFilter(today: string): ReadState<DayFilterOf> {
  const { scope } = useHomeScope();
  const { picked } = usePickedBusinesses();
  const catalog = useQuery(noticeQueries.summary(catalogInputOf(today)));
  const history = useQuery(myNoticeQueries.bidHistory(scope, picked));
  // 앞 사업장이나 앞날의 답으로 거르면 쓰지 않을 공고를 한 번 더 묻는다.
  const isCurrent = !history.isPlaceholderData && !catalog.isPlaceholderData;
  const value = useMemo((): DayFilterOf | null => {
    if (!isCurrent || catalog.data === undefined || history.data?.kind !== 'history') return null;
    const [known, { response }] = [catalog.data, history.data];
    return (day) => dayFilter(day, today, known, response);
  }, [isCurrent, catalog.data, history.data, today]);
  if (value !== null) return { kind: 'ready', value, refreshing: false };
  if (catalog.isError || history.isError || history.data?.kind === 'forbidden')
    return {
      kind: 'failed',
      retry: () => {
        void catalog.refetch();
        void history.refetch();
      }
    };
  return { kind: 'pending' };
}
