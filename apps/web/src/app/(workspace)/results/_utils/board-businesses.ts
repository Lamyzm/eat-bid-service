/**
 * @module 책임: 결과 화면이 보일 사업장의 차례와 이름을 등록 사업장 목록에서 만든다. 이름은 eaT 명단에서 관측한 상호이고, 없으면 등록 차례의 `N번 사업장`이다 —
 * 홈·넣을 공고와 같은 이름이라야 사장님이 어느 사업장인지 맞춘다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

import { shortFirmName } from '@/shared/lib/short-firm-name';

export interface BoardBusiness {
  readonly businessId: string;
  /** eaT 명단에 적힌 온 이름이다. */
  readonly name: string;
  /** 좁은 칸에 쓰는 이름이다(앞뒤의 법인 꼴을 뗐다). */
  readonly shortName: string;
  /** eaT 명단에서 찾은 업체다. 등록했지만 아직 찾지 못한 사업장은 null이고 기록이 없다. */
  readonly supplierPartyId: string | null;
}

export function presentBoardBusinesses(
  listed: MyBusinessesV1Response | null
): readonly BoardBusiness[] {
  return (listed?.businesses ?? []).map((business, index) => {
    const name = business.supplierLabel ?? `${index + 1}번 사업장`;
    return {
      businessId: business.businessId,
      name,
      shortName: shortFirmName(name),
      supplierPartyId:
        business.supplier.kind === 'linked' ? business.supplier.supplierPartyId : null
    };
  });
}

/** 사업장 id로 이름을 찾는다. 목록을 못 읽었으면 어느 사업장인지 지어내지 않고 `사업장`이라고만 한다. */
export type BusinessNames = (businessId: string) => string;

export function businessNamesOf(businesses: readonly BoardBusiness[]): BusinessNames {
  const names = new Map(businesses.map((business) => [business.businessId, business.shortName]));
  return (businessId) => names.get(businessId) ?? '사업장';
}

/** 사업장 id로 eaT 명단의 업체를 찾는다. 목록을 못 읽었거나 아직 찾지 못한 사업장이면 null이다. */
export type BusinessFirms = (businessId: string) => string | null;

export function businessFirmsOf(businesses: readonly BoardBusiness[]): BusinessFirms {
  const firms = new Map(
    businesses.map(({ businessId, supplierPartyId }) => [businessId, supplierPartyId])
  );
  return (businessId) => firms.get(businessId) ?? null;
}
