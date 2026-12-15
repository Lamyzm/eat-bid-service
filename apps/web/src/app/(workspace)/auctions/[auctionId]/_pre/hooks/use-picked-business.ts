/**
 * @module 책임: 값 칸에서 고른 사업장을 주소(`biz`)에 두고 읽는다. 주소의 id가 계정 사업장이 아니면 첫 사업장으로 읽는다 — 손으로 고친 주소가
 * 빈 칸을 만들지 않게 한다.
 */
'use client';

import { useQueryState } from 'nuqs';

import { auctionSearchParsers } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-search';

export function usePickedBusiness(businessIds: readonly string[]) {
  const [biz, setBiz] = useQueryState('biz', { ...auctionSearchParsers.biz, history: 'replace' });
  const picked = biz !== null && businessIds.includes(biz) ? biz : (businessIds[0] ?? null);
  return { picked, pick: (businessId: string) => void setBiz(businessId) };
}
