/**
 * @module 책임: 이 학교에 자주 넣는 업체 응답을 목록 줄로 옮긴다. 내 사업장인 업체는 줄을 빼지 않고 계정이 부르는 사업장 이름과
 * `내 사업장` 표지를 단다 — 다른 업체가 eatbid 고객인지는 싣지도 보이지도 않는다(PDR-0032 결정 7).
 */
import type { OrganizationBiddersV1Response } from '@eatbid/contracts/api/v1/organizations';

import type { BiddersView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

export function presentBidders(
  response: OrganizationBiddersV1Response,
  /** 원본 업체 id → 내 사업장 이름이다. */
  mine: ReadonlyMap<string, string>
): BiddersView {
  return {
    kind: 'bidders',
    auctionCount: response.meta.auctionCount,
    lines: response.bidders.map((bidder) => {
      const own = mine.get(bidder.supplierPartyId);
      return {
        key: bidder.supplierPartyId,
        name: own ?? bidder.name ?? '이름 모름',
        mine: own !== undefined,
        bidCount: bidder.bidCount,
        wonCount: bidder.wonCount
      };
    })
  };
}
