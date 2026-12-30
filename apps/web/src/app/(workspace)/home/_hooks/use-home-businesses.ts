/** @module 책임: 등록 사업장 목록을 홈이 쓰는 이름과 차례로 돌려준다. 목록을 못 읽으면 빈 목록이고, 칸은 이름 자리에 `사업장`을 쓴다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { accountQueries } from '@/api/account';

import {
  businessNamesOf,
  presentHomeBusinesses,
  type BusinessNames,
  type HomeBusiness
} from '../_utils/home-businesses';
import { useHomeScope } from './use-home-scope';

export interface HomeBusinesses {
  readonly businesses: readonly HomeBusiness[];
  readonly nameOf: BusinessNames;
}

export function useHomeBusinesses(): HomeBusinesses {
  const { scope } = useHomeScope();
  const { data } = useQuery(accountQueries.businesses(scope));
  return useMemo(() => {
    const businesses = presentHomeBusinesses(data ?? null);
    return { businesses, nameOf: businessNamesOf(businesses) };
  }, [data]);
}
