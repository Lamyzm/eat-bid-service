/**
 * @module 책임: 범례에서 지역 점을 켰을 때만 그 참가제한지역의 지난 낙찰 점을 읽고, 이 학교 점을 뺀 그림 점과 건수를 상태 union으로 돌려준다.
 * 기본은 꺼져 있어 첫 화면은 이 조회를 하지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { awardPointsQueries } from '@/api/analysis';

import type { PastConditions } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/filter-past';
import type { AreaDot } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-plot';
import type { PastAwardsView } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { instantMilliseconds } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/instant-clock';

export type AreaPointsState =
  | { readonly kind: 'off' }
  | { readonly kind: 'loading' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'points'; readonly dots: readonly AreaDot[] };

export function useAreaPoints(
  view: PastAwardsView,
  conditions: PastConditions,
  on: boolean
): AreaPointsState {
  const area = view.area;
  const query = useQuery({
    ...awardPointsQueries.points({
      eligibilityAreaId: area?.id ?? '0',
      period: conditions.period,
      floorRate: view.floorRate,
      baseAmountNear: view.baseAmount,
      off: conditions.off
    }),
    enabled: on && area !== null
  });
  if (!on || area === null) return { kind: 'off' };
  if (query.isError) return { kind: 'failed' };
  if (query.data === undefined) return { kind: 'loading' };
  if (query.data.kind === 'not-found') return { kind: 'failed' };
  return {
    kind: 'points',
    dots: query.data.response.points
      .filter((point) => point.organizationId !== view.organizationId)
      .map((point) => ({
        id: point.auctionId,
        at: instantMilliseconds(point.openedAt),
        gapPp: point.aboveFloorPp.value
      }))
  };
}
