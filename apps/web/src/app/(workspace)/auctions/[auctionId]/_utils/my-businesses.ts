/**
 * @module 책임: 계정의 등록 사업장을 공고 상세가 부르는 이름(eaT 명단의 업체명, 모르면 `사업장 N`)과 명단을 잇는 원본 업체 id로 한 번 옮긴다.
 * 값 칸·내 결과·명단·낙찰 업체가 같은 이름을 쓰게 한다.
 */
import type { MyBusinessesV1Response } from '@eatbid/contracts/api/v1/me';

export interface BusinessRef {
  readonly businessId: string;
  /** 등록 순번(1부터)이다. 이름을 모르는 사업장의 `사업장 N`과 그림의 번호 표지가 이 수를 쓴다. */
  readonly number: number;
  readonly name: string;
  /** 원본 업체로 이어졌으면 그 id다. 명단 줄과 잇는 열쇠이고 이름으로 잇지 않는다(AGENTS 2). */
  readonly supplierPartyId: string | null;
}

export function businessRefs(response: MyBusinessesV1Response): readonly BusinessRef[] {
  return response.businesses.map((business, index) => ({
    businessId: business.businessId,
    number: index + 1,
    name: business.supplierLabel ?? `사업장 ${index + 1}`,
    supplierPartyId: business.supplier.kind === 'linked' ? business.supplier.supplierPartyId : null
  }));
}
