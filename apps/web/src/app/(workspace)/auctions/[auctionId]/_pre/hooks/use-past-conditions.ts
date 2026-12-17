/**
 * @module 책임: 지난 낙찰 조건(기간·끈 조건)을 주소에 두고 읽고 바꾼다. 그림·표·지역 점 조회가 같은 조건을 본다.
 */
'use client';

import type { AwardPointCondition, AwardPointPeriod } from '@eatbid/contracts/api/v1/analysis';
import { useQueryStates } from 'nuqs';

import { auctionSearchParsers } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-search';
import type { PastConditions } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/filter-past';

export function usePastConditions() {
  const [search, setSearch] = useQueryStates(
    { period: auctionSearchParsers.period, off: auctionSearchParsers.off },
    { history: 'replace' }
  );
  const conditions: PastConditions = { period: search.period, off: search.off };
  return {
    conditions,
    setPeriod: (period: AwardPointPeriod) => void setSearch({ period }),
    setCondition: (condition: AwardPointCondition, on: boolean) =>
      void setSearch({
        off: on
          ? search.off.filter((item) => item !== condition)
          : [...new Set([...search.off, condition])]
      })
  };
}
