/**
 * @module 책임: 계정의 학습 업체가 무엇인지 정하는 순수 규칙을 소유한다(ADR 0089 결정 4). 같은 번호가 여러 계정에 있어도 계정마다 자기 사업장에서 고른다(#473).
 */

/** 계정의 사업장 하나다. 등록 순서대로 온다. `supplierPartyId`는 서버 대조로 이어진 업체이고 없으면 null이다. */
export interface AccountBusiness {
  readonly registeredBusinessId: bigint;
  readonly supplierPartyId: bigint | null;
}

export type LearnedFirm =
  | { readonly supplierPartyId: bigint; readonly source: "designated" }
  | { readonly supplierPartyId: bigint; readonly source: "first-business" };

/**
 * 계정의 학습 업체다. 명시 지정이 이 계정 사업장의 업체로 이어지면 그 업체이고, 아니면(지정이 없거나 그 사업장을 뺐으면) 업체가 이어진 첫 등록
 * 사업장의 업체다(ADR 0089 결정 4, 사용자 결정 A). 업체가 이어진 사업장이 없으면 null이다.
 */
export function learnedFirmOf(
  businesses: readonly AccountBusiness[],
  designatedSupplierPartyId: bigint | null,
): LearnedFirm | null {
  const linked = businesses.filter((business) => business.supplierPartyId !== null);
  if (designatedSupplierPartyId !== null && linked.some((business) => business.supplierPartyId === designatedSupplierPartyId)) {
    return { supplierPartyId: designatedSupplierPartyId, source: "designated" };
  }
  const first = linked[0]?.supplierPartyId;
  return first === undefined || first === null ? null : { supplierPartyId: first, source: "first-business" };
}
