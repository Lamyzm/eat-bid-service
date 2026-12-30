/** @module 책임: 내 계정의 칸들이 같은 사업장을 같은 이름으로 부르게 한다. eaT 명단에 상호가 없으면 등록 차례의 `N번 사업장`이다. */
import type { RegisteredBusiness } from '@eatbid/contracts/api/v1/me';

import { shortFirmName } from '@/shared/lib/short-firm-name';

export function businessNames(
  businesses: readonly RegisteredBusiness[]
): ReadonlyMap<string, string> {
  return new Map(
    businesses.map(({ businessId, supplierLabel }, index) => [
      businessId,
      supplierLabel == null ? numberedBusiness(index) : shortFirmName(supplierLabel)
    ])
  );
}

export function numberedBusiness(index: number): string {
  return `${index + 1}번 사업장`;
}
