/** @module 책임: 등록 사업장 목록을 결과 화면이 쓰는 이름과 차례로 돌려준다. 목록을 못 읽으면 빈 목록이고, 칸은 이름 자리에 `사업장`을 쓴다. */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { accountQueries } from '@/api/account';

import {
  businessFirmsOf,
  businessNamesOf,
  presentBoardBusinesses,
  type BoardBusiness,
  type BusinessFirms,
  type BusinessNames
} from '../_utils/board-businesses';
import { useBoardScope } from './use-board-scope';

export interface BoardBusinesses {
  readonly businesses: readonly BoardBusiness[];
  readonly nameOf: BusinessNames;
  readonly firmOf: BusinessFirms;
}

export function useBoardBusinesses(): BoardBusinesses {
  const { owner } = useBoardScope();
  const { data } = useQuery(accountQueries.businesses(owner));
  return useMemo(() => {
    const businesses = presentBoardBusinesses(data ?? null);
    return {
      businesses,
      nameOf: businessNamesOf(businesses),
      firmOf: businessFirmsOf(businesses)
    };
  }, [data]);
}
