/**
 * @module 책임: 지금 주소의 거름을 만들 재료(최근 1년 넣은 지역·품목, 지역 이름)를 읽어 거름 하나로 돌려준다. 재료를 모르는 동안에는 목록을 조회하지 않는다 —
 * 전국 목록이 먼저 보였다가 바뀌지 않게 한다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';
import { noticeQueries } from '@/api/auctions';

import { presentFilter } from '@/entities/open-notice/utils/notice-filter';
import { catalogInputOf } from '@/entities/open-notice/utils/notice-input';
import type { NoticeFilterRead } from '@/entities/open-notice/utils/notice-summary';
import type { ReadState } from '../_utils/read-state';
import { useNoticeScope } from './use-notice-scope';
import { useNoticeSearch } from './use-notice-search';
import { usePickedBusinesses } from './use-picked-businesses';
import { useToday } from './use-today';

export function useNoticeFilter(): ReadState<NoticeFilterRead> {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const { search } = useNoticeSearch();
  const today = useToday();
  const router = useRouter();
  const catalog = useQuery(noticeQueries.summary(catalogInputOf(today)));
  const history = useQuery(myNoticeQueries.bidHistory(scope, picked));
  const value = useMemo(() => {
    if (catalog.data?.facets === undefined || history.data?.kind !== 'history') return null;
    return {
      ...presentFilter(search, today, catalog.data, history.data.response),
      open: { total: catalog.data.totalCount, facets: catalog.data.facets }
    };
  }, [catalog.data, history.data, search, today]);
  if (value !== null)
    return {
      kind: 'ready',
      value,
      refreshing: history.isPlaceholderData || catalog.isPlaceholderData
    };
  // 화면을 연 뒤 사업장이 계정에서 빠졌다. 서버 화면을 다시 받으면 권한 안내가 판 전체에 한 번 선다.
  if (history.data?.kind === 'forbidden') return { kind: 'failed', retry: () => router.refresh() };
  const uncounted = catalog.data !== undefined && catalog.data.facets === undefined;
  if (catalog.isError || history.isError || uncounted)
    return {
      kind: 'failed',
      subject: history.isError ? '최근 넣은 지역과 품목' : '공고 건수',
      retry: () => {
        if (catalog.isError || uncounted) void catalog.refetch();
        if (history.isError) void history.refetch();
      }
    };
  return { kind: 'pending' };
}
