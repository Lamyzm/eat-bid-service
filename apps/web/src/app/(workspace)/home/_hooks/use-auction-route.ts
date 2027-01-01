/**
 * @module 책임: 홈의 공고를 누르면 가는 공고 상세 주소를 만든다. 홈에서 고른 사업장을 함께 넘겨 상세도 그 사업장으로 열리게 한다. 고른 곳이 없으면 싣지 않아 상세가
 * 스스로 기준 사업장을 정한다.
 */
'use client';

import { useCallback } from 'react';

import { buildAuctionRoute, type AuctionRoute } from '@/routing/auction';

import { usePickedBusinesses } from './use-picked-businesses';

export type AuctionRouteOf = (auctionId: string) => AuctionRoute;

export function useAuctionRoute(): AuctionRouteOf {
  const { picked } = usePickedBusinesses();
  return useCallback(
    (auctionId: string) => buildAuctionRoute({ auctionId, businessIds: picked }),
    [picked]
  );
}
