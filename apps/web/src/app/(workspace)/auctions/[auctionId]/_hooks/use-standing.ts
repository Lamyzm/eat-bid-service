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
import { mapRead, readOf, type ReadState } from '../_utils/read-state';
import { standingOf } from '../_utils/standing';
import { useAuctionScope } from './use-auction-scope';
import { useOutcome } from './use-outcome';

export interface Standing {
  readonly businesses: readonly OwnBusiness[];
  /** 등록한 사업장이 없거나 목록을 못 읽었으면 null이다. */
  readonly standing: OwnBusiness | null;
  /** 사업장이 있어야 말할 수 있는 칸이 고르는 상태다. 등록한 곳이 없는 것과 목록을 못 읽은 것을 나눈다. */
  readonly registered: ReadState<boolean>;
  readonly pick: (businessId: string) => void;
}

export function useStanding(): Standing {
  const { scope } = useAuctionScope();
  const query = useQuery(accountQueries.businesses(scope));
  const { data } = query;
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
    registered: mapRead(readOf(query), () => businesses.length > 0),
    pick
  };
}
