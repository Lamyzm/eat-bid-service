/** @module 책임: 등록 사업장 목록을 홈이 쓰는 이름과 차례로 돌려주고, 지금 보는 사업장이 여럿인지 말한다. 목록을 못 읽으면 빈 목록이고, 칸은 이름 자리에 `사업장`을 쓴다. */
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
import { usePickedBusinesses } from './use-picked-businesses';

export interface HomeBusinesses {
  readonly businesses: readonly HomeBusiness[];
  readonly nameOf: BusinessNames;
  /** 지금 보는 사업장이 여럿인가다. 하나면 줄마다 사업장 이름을 되풀이하지 않는다. */
  readonly isMany: boolean;
}

export function useHomeBusinesses(): HomeBusinesses {
  const { scope } = useHomeScope();
  const { data } = useQuery(accountQueries.businesses(scope));
  const { picked } = usePickedBusinesses();
  const pickedCount = picked.length;
  return useMemo(() => {
    const businesses = presentHomeBusinesses(data ?? null);
    return {
      businesses,
      nameOf: businessNamesOf(businesses),
      isMany: (pickedCount || businesses.length) > 1
    };
  }, [data, pickedCount]);
}
