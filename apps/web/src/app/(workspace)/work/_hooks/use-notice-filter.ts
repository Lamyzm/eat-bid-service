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

import { presentBasis, resolveAreas, type AreaBasis, type AreaScope } from '../_utils/areas';
import { catalogInputOf, type NoticeFilter } from '../_utils/notice-input';
import type { ReadState } from '../_utils/read-state';
import { useNoticeScope } from './use-notice-scope';
import { useNoticeSearch } from './use-notice-search';
import { usePickedBusinesses } from './use-picked-businesses';
import { useToday } from './use-today';

export interface NoticeFilterRead {
  readonly filter: NoticeFilter;
  readonly areas: AreaScope;
  readonly basis: AreaBasis;
  /** `최근 넣은` 칩이 켤 지역이다. 넣은 기록이 없으면 비어 있다. */
  readonly recentIds: readonly string[];
  /** 거름과 무관한 전체 수다. */
  readonly open: { readonly total: number; readonly announcedToday: number };
}

export function useNoticeFilter(): ReadState<NoticeFilterRead> {
  const { scope } = useNoticeScope();
  const { picked } = usePickedBusinesses();
  const { search } = useNoticeSearch();
  const today = useToday();
  const router = useRouter();
  const catalog = useQuery(noticeQueries.summary(catalogInputOf(today)));
  const recent = useQuery(myNoticeQueries.recentAreas(scope, picked));
  const value = useMemo(() => {
    if (catalog.data === undefined || recent.data?.kind !== 'areas') return null;
    const basis = presentBasis(catalog.data, recent.data.response);
    const areas = resolveAreas({ chosen: search.area, without: search.without }, basis);
    return {
      filter: { search, areaIds: areas.ids, today },
      areas,
      basis,
      recentIds: resolveAreas({ chosen: null, without: [] }, basis).ids,
      open: {
        total: catalog.data.totalCount,
        announcedToday: catalog.data.facets?.announcedToday ?? 0
      }
    };
  }, [catalog.data, recent.data, search, today]);
  if (value !== null) return { kind: 'ready', value, refreshing: recent.isPlaceholderData };
  // 화면을 연 뒤 사업장이 계정에서 빠졌다. 서버 화면을 다시 받으면 권한 안내가 판 전체에 한 번 선다.
  if (recent.data?.kind === 'forbidden') return { kind: 'failed', retry: () => router.refresh() };
  if (catalog.isError || recent.isError)
    return {
      kind: 'failed',
      retry: () => {
        if (catalog.isError) void catalog.refetch();
        if (recent.isError) void recent.refetch();
      }
    };
  return { kind: 'pending' };
}
