/**
 * @module 책임: 공고 상세가 업체와 내 사업장을 부르는 이름을 하나로 정한다. 이름은 eaT 명단에서 관측한 상호이고, 아직 못 찾은 사업장은 등록 차례의
 * `N번 사업장`이다. 상호를 못 읽은 업체를 지어내지 않는다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import { shortFirmName } from '@/shared/lib/short-firm-name';

export interface OwnBusiness {
  readonly businessId: string;
  readonly name: string;
  /** eaT 명단에서 찾은 업체 번호다. 아직 못 찾았으면 null이고 기록이 없다. */
  readonly supplierPartyId: string | null;
}

export function firmNameOf(name: string | null): string {
  return name === null ? '이름 없는 업체' : shortFirmName(name);
}

export function presentBusinesses(listed: MyBusinessesV1Response | null): readonly OwnBusiness[] {
  return (listed?.businesses ?? []).map((business, index) => ({
    businessId: business.businessId,
    name: shortFirmName(business.supplierLabel ?? `${index + 1}번 사업장`),
    supplierPartyId: business.supplier.kind === 'linked' ? business.supplier.supplierPartyId : null
  }));
}
