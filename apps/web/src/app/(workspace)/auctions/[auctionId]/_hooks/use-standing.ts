/**
 * @module 책임: 내 사업장 목록과 화면의 기준 사업장 한 곳을 돌려주고, 기준을 주소(`biz`)로 바꾼다. 서버 왕복 없이 주소만 바꾸고 방문 기록은 쌓지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useQueryStates } from 'nuqs';
import { useCallback, useMemo } from 'react';

import { accountQueries } from '@/api/account';

import { auctionSearchParsers } from '../_utils/auction-search';
import { presentBusinesses, type OwnBusiness } from '../_utils/names';
import { standingOf } from '../_utils/standing';
import { useAuctionScope } from './use-auction-scope';
import { useOutcome } from './use-outcome';

export interface Standing {
  readonly businesses: readonly OwnBusiness[];
  /** 등록한 사업장이 없거나 목록을 못 읽었으면 null이다. */
  readonly standing: OwnBusiness | null;
  /** 사업장 목록을 읽었고 등록한 곳이 없다. 못 읽은 것과 다르다. */
  readonly none: boolean;
  readonly pick: (businessId: string) => void;
}

export function useStanding(): Standing {
  const { scope } = useAuctionScope();
  const { data } = useQuery(accountQueries.businesses(scope));
  const [search, setSearch] = useQueryStates(auctionSearchParsers, { history: 'replace' });
  const outcome = useOutcome();
  const businesses = useMemo(() => presentBusinesses(data ?? null), [data]);
  const pick = useCallback(
    (businessId: string) => void setSearch({ biz: [businessId] }),
    [setSearch]
  );
  return {
    businesses,
    standing: standingOf(businesses, search.biz, outcome.kind === 'ready' ? outcome.value : null),
    none: data !== undefined && businesses.length === 0,
    pick
  };
}
