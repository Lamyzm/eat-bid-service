/** @module 책임: 등록 사업장 목록을 넣을 공고가 쓰는 이름과 차례로 돌려준다. 목록을 못 읽으면 빈 목록이고, 칸은 이름 자리에 `사업장`을 쓴다. */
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
import { useNoticeScope } from './use-notice-scope';

export interface NoticeBusinesses {
  readonly businesses: readonly NoticeBusiness[];
  readonly nameOf: BusinessNames;
}

export function useNoticeBusinesses(): NoticeBusinesses {
  const { scope } = useNoticeScope();
  const { data } = useQuery(accountQueries.businesses(scope));
  return useMemo(() => {
    const businesses = presentNoticeBusinesses(data ?? null);
    return { businesses, nameOf: businessNamesOf(businesses) };
  }, [data]);
}
