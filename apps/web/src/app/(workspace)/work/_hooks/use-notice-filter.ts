/**
 * @module 책임: 주소의 거름에 최근 넣은 지역과 지역 이름을 더해, 목록과 요약이 함께 쓰는 거름 하나로 만든다. 최근 넣은 지역을 모르는 동안에는 조회하지 않는다 —
 * 전국 목록이 먼저 보였다가 바뀌지 않게 한다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useMemo } from 'react';

import { myNoticeQueries } from '@/api/account';
import { noticeQueries } from '@/api/auctions';

import { presentBasis, resolveAreas } from '../_utils/areas';
import { catalogInputOf } from '../_utils/notice-input';
import type { NoticeFilterRead } from '../_utils/notice-summary';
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
  const recent = useQuery(myNoticeQueries.recentAreas(scope, picked));
  const value = useMemo(() => {
    if (catalog.data?.facets === undefined || recent.data?.kind !== 'areas') return null;
    const basis = presentBasis(catalog.data, recent.data.response);
    const areas = resolveAreas({ chosen: search.area, without: search.without }, basis);
    return {
      filter: { search, areaIds: areas.ids, today },
      areas,
      basis,
      recentIds: resolveAreas({ chosen: null, without: [] }, basis).ids,
      open: { total: catalog.data.totalCount, facets: catalog.data.facets }
    };
  }, [catalog.data, recent.data, search, today]);
  if (value !== null)
    return {
      kind: 'ready',
      value,
      refreshing: recent.isPlaceholderData || catalog.isPlaceholderData
    };
  // 화면을 연 뒤 사업장이 계정에서 빠졌다. 서버 화면을 다시 받으면 권한 안내가 판 전체에 한 번 선다.
  if (recent.data?.kind === 'forbidden') return { kind: 'failed', retry: () => router.refresh() };
  const uncounted = catalog.data !== undefined && catalog.data.facets === undefined;
  if (catalog.isError || recent.isError || uncounted)
    return {
      kind: 'failed',
      subject: recent.isError ? '최근 넣은 지역' : '공고 건수',
      retry: () => {
        if (catalog.isError || uncounted) void catalog.refetch();
        if (recent.isError) void recent.refetch();
      }
    };
  return { kind: 'pending' };
}
