/**
 * @module 책임: 업체 한 곳 화면과 그 아래 성적 화면이 주소의 업체 번호를 같은 규칙으로 읽게 한다.
 */

/** 주소의 업체 번호는 선행 0 없는 양의 정수 글자만 받는다(ADR 0018). 아니면 없는 업체다. */
const SUPPLIER_PARTY_ID = /^[1-9]\d{0,18}$/u;

export function isSupplierPartyId(text: string): boolean {
  return SUPPLIER_PARTY_ID.test(text);
}
