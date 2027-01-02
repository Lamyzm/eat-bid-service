/** @module 책임: 등록 사업장 목록을 넣을 공고가 쓰는 이름과 차례로 돌려준다. 목록을 못 읽으면 빈 목록이다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { accountQueries } from '@/api/account';

import {
  businessNamesOf,
  presentNoticeBusinesses,
  type BusinessNames,
  type NoticeBusiness
} from '../_utils/businesses';
import type { ReadEnd } from '../_utils/read-state';
import { useNoticeScope } from './use-notice-scope';

export interface NoticeBusinesses {
  readonly businesses: readonly NoticeBusiness[];
  readonly nameOf: BusinessNames;
}

/** 목록이 비었을 때 등록한 사업장이 없는 것인지 아직 모르는 것인지 가른다. */
export function useBusinessesEnd(): ReadEnd {
  const { scope } = useNoticeScope();
  const { data, isPending, refetch } = useQuery(accountQueries.businesses(scope));
  const isRead = data !== undefined;
  return useMemo(() => {
    if (isRead) return { kind: 'ready' };
    return isPending ? { kind: 'pending' } : { kind: 'failed', retry: () => void refetch() };
  }, [isRead, isPending, refetch]);
}

export function useNoticeBusinesses(): NoticeBusinesses {
  const { scope } = useNoticeScope();
  const { data } = useQuery(accountQueries.businesses(scope));
  return useMemo(() => {
    const businesses = presentNoticeBusinesses(data ?? null);
    return { businesses, nameOf: businessNamesOf(businesses) };
  }, [data]);
}
