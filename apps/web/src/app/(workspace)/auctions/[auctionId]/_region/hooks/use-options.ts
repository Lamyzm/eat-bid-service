/**
 * @module 책임: 지역과 품목을 고르는 판의 건수를 읽는다. 판이 열려 있을 때만 부른다(#1011). 못 읽으면 건수 없이도 고를 수 있어야 해서 실패를 따로 내지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { analysisQueries, type AnalysisRegionOptionsV1Response } from '@/api/analysis';

import type { ItemPick } from '@/app/(workspace)/auctions/[auctionId]/_utils/item-pick';
import type { Notice, NoticeRegion } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import type { Area, MarketQuery } from '../utils/condition';

export interface AreaOption {
  readonly area: Area;
  readonly count: number | null;
  /** 이 공고의 학교가 있는 지역이다. */
  readonly own: boolean;
}

type RegionCount = AnalysisRegionOptionsV1Response['sidoCounts'][number];

/** 이 학교가 있는 곳이 맨 앞이고 나머지는 서버 차례다. */
function ownFirst(
  counts: readonly RegionCount[],
  own: NoticeRegion | null
): readonly { readonly region: NoticeRegion; readonly count: number; readonly own: boolean }[] {
  return counts
    .flatMap(({ region, count }) =>
      region.label === null
        ? []
        : [
            {
              region: { codeValueId: region.codeValueId, name: region.label },
              count,
              own: region.codeValueId === own?.codeValueId
            }
          ]
    )
    .toSorted((left, right) => Number(right.own) - Number(left.own));
}

function sidoOption({
  region,
  count,
  own
}: {
  readonly region: NoticeRegion;
  readonly count: number | null;
  readonly own: boolean;
}): AreaOption {
  return { area: { kind: 'sido', sido: region }, count, own };
}

export function useSidoOptions(query: MarketQuery, notice: Notice): readonly AreaOption[] {
  const { data } = useQuery(analysisQueries.regionOptions(query));
  const [first, ...rest] =
    data === undefined
      ? notice.sido === null
        ? []
        : [{ region: notice.sido, count: null, own: true }]
      : ownFirst(data.sidoCounts, notice.sido);
  // 지역을 못 읽은 공고까지 더해야 전국의 건수다. 같은 응답이 서로 겹치지 않게 나눠 준 수다.
  const national =
    data === undefined
      ? null
      : data.sidoCounts.reduce((sum, { count }) => sum + count, data.regionUnobservedCount);
  return [
    ...(first === undefined ? [] : [sidoOption(first)]),
    { area: { kind: 'national' }, count: national, own: false },
    ...rest.map(sidoOption)
  ];
}

export function useSigunguOptions(
  query: MarketQuery,
  sido: NoticeRegion,
  notice: Notice
): readonly AreaOption[] {
  const { data } = useQuery(analysisQueries.regionOptions({ ...query, sido: sido.codeValueId }));
  // 다른 시도를 고르는 동안 앞 시도의 시군구가 남지 않게 시도 안의 건수만 쓴다.
  return [
    {
      area: { kind: 'sido', sido },
      count:
        data?.sidoCounts.find(({ region }) => region.codeValueId === sido.codeValueId)?.count ??
        null,
      own: false
    },
    ...ownFirst(data?.sigunguCounts ?? [], notice.sigungu).map(
      ({ region, count, own }): AreaOption => ({
        area: { kind: 'sigungu', sido, sigungu: region },
        count,
        own
      })
    )
  ];
}

export function useItemCounts(query: MarketQuery): {
  readonly total: number | null;
  readonly of: (item: ItemPick) => number | null;
} {
  const { data } = useQuery(analysisQueries.itemOptions(query));
  return {
    total: data?.itemTotalCount ?? null,
    of: (item) =>
      data === undefined
        ? null
        : item === 'unknown'
          ? data.itemUnknownCount
          : (data.itemCounts.find((each) => each.item === item)?.count ?? null)
  };
}
