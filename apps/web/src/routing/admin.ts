/**
 * @module 책임: 운영 고객 한 명 화면과 운영자 업체 둘러보기(넣을 공고 `?firm=`)로 가는 주소를 만든다. 고객 목록·고객 화면이 같은 주소를 쓴다.
 *
 * 주소의 식별자는 계정의 내부 숫자 ID다. 고객 이름은 표시용이라 주소에 넣지 않는다(AGENTS 2, admin-area §3.1).
 */
export type CustomerRoute = `/admin/customers/${string}`;

export function buildCustomerRoute(workspaceId: string): CustomerRoute {
  return `/admin/customers/${encodeURIComponent(workspaceId)}`;
}

export type FirmBrowseRoute = `/work?${string}`;

/** 운영자는 학습 업체·이용권과 상관없이 어느 업체 값이든 넣을 공고 업체 둘러보기로 본다(#251). */
export function buildFirmBrowseRoute(supplierPartyId: string): FirmBrowseRoute {
  return `/work?${new URLSearchParams({ firm: supplierPartyId }).toString()}`;
}
