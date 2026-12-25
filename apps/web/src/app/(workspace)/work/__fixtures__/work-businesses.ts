import type { BidBoardBusinessAreaWire, RegisteredBusiness } from '@eatbid/contracts/api/v1/me';

import type { WorkBusiness } from '../_browse/utils/present-business-values';

/** 등록 사업장 표본을 값 칸 시험이 받는 사업장 차례로 옮긴다. */
export function presentWorkBusinesses(
  listed: readonly RegisteredBusiness[],
  areas: readonly BidBoardBusinessAreaWire[]
): readonly WorkBusiness[] {
  const sourceOf = new Map(areas.map((area) => [area.registeredBusinessId, area.source]));
  return listed.map((business, index) => ({
    id: business.businessId,
    name: business.supplierLabel ?? `${index + 1}번 사업장`,
    receiving: (sourceOf.get(business.businessId) ?? 'unset') !== 'unset'
  }));
}
