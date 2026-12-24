/**
 * @module 책임: 같은 지역과 품목의 달마다 낙찰 분포를 읽어, 지난 공고마다 그 달의 가운데 절반을 찾아 준다. 하한율이나 품목이 이 공고와 다른 공고에는 견줄 값이 없다.
 */
'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';

import { analysisQueries, type AnalysisMonthlyQueryInput } from '@/api/analysis';
import {
  instantMilliseconds,
  kstDateDays,
  kstDateTextOf,
  kstDateTextOfDays
} from '@/shared/lib/instant-clock';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { PastSource, RegionBand } from '../utils/past-lines';

/** 지난 회차 조회의 기간(24개월)과 같다. */
const DAYS = 731;

export function usePastRegion(): PastSource['region'] {
  const { reads, notice } = useAuctionScope();
  const input = useMemo((): AnalysisMonthlyQueryInput | null => {
    if (reads.market === null) return null;
    const { include: _summary, ...market } = reads.market;
    return { ...market, from: kstDateTextOfDays(kstDateDays(market.to) - DAYS) };
  }, [reads.market]);
  const { data } = useQuery(analysisQueries.monthly(input));
  return useMemo(() => {
    if (data === undefined || data.rateBasis !== 'base' || notice.sido === null) return null;
    const bands = new Map(
      data.months.flatMap(({ month, comparison: { p25, p50, p75 } }): [string, RegionBand][] =>
        p25 === null || p50 === null || p75 === null
          ? []
          : [
              [
                month,
                { low: rateOf(p25.value), middle: rateOf(p50.value), high: rateOf(p75.value) }
              ]
            ]
      )
    );
    const cohort = notice.items.join(',');
    return {
      name: `${notice.sido.name} ${itemText(notice.items)} 낙찰`,
      of: (round: Round) =>
        Number(round.floorRate) !== Number(notice.floorRate) || round.items.join(',') !== cohort
          ? null
          : (bands.get(kstDateTextOf(instantMilliseconds(round.openedAt)).slice(0, 7)) ?? null)
    };
  }, [data, notice]);
}
