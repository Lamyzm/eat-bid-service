/**
 * @module 책임: 운영 고객 한 명 화면·전화할 곳·업체 찾기·통화 대본·업체 한 곳 화면·통화 화면·업체 성적 화면·수집 관제 모드 상세·`이용 중` 고객 목록·고객을 고른 자리 화면과 운영자 업체 둘러보기(넣을 공고의 `?firm=`)로 가는 주소를 만든다. 고객 목록·고객 화면이 같은 주소를 쓴다.
 *
 * 주소의 식별자는 계정의 내부 숫자 ID다. 고객 이름은 표시용이라 주소에 넣지 않는다(AGENTS 2, admin-area §3.1).
 */
export type CustomerRoute = `/admin/customers/${string}`;

export function buildCustomerRoute(workspaceId: string): CustomerRoute {
  return `/admin/customers/${encodeURIComponent(workspaceId)}`;
}

export type CustomerListRoute = '/admin/customers' | `/admin/customers?${string}`;

/**
 * `이용 중` 칩을 켠 고객 목록이다. 할 일 요약의 `이용 중 고객` 칸이 이 목록의 수를 세므로 같은 목록으로 간다(#1144). 주소 이름(`state`)은
 * 고객 목록 주소 parser가 소유하며 그 이름을 바꾸면 여기도 함께 바꾼다.
 */
export const ACTIVE_CUSTOMERS_ROUTE: CustomerListRoute = '/admin/customers?state=active';

/** 이용 중인데 맡은 지역이 없는 고객 목록이다. 자리 화면의 띠가 이름을 다 적지 못할 때 나머지를 보러 간다(#1600). */
export const NO_AREA_CUSTOMERS_ROUTE: CustomerListRoute = '/admin/customers?state=no-area';

export type SeatRoute = '/admin/seats' | `/admin/seats?${string}`;

/**
 * 고객을 고른 채로 여는 `자리` 화면이다. 고객 화면의 `맡은 지역 정하기`, 고객 목록의 `지역 없음`, 자리 화면 맨 위의 지역 없는 고객이 쓴다(#1600). `area`를 주면 그 지역만 찾은 채로 연다.
 * 주소 이름(`customer`, `area`)은 자리 화면의 주소 parser와 같아야 한다.
 */
export function buildSeatRoute(input: {
  readonly workspaceId: string;
  readonly areaCodeValueId?: string;
}): SeatRoute {
  const query = new URLSearchParams({ customer: input.workspaceId });
  if (input.areaCodeValueId !== undefined) query.set('area', input.areaCodeValueId);
  return `/admin/seats?${query.toString()}`;
}

/** 고객 화면의 `넣을 지역` 판으로 바로 간다(#482). 할 일의 지역 정할 사업장 줄이 쓴다(#701). */
export function buildCustomerAreaRoute(workspaceId: string): CustomerRoute {
  return `${buildCustomerRoute(workspaceId)}#business-areas`;
}

/** 통화하려고 담은 업체 목록이다. `firm`은 위 칸에 펼친 업체이고, 주소 이름은 그 화면의 주소 parser와 같아야 한다(#1689). */
export const CALL_LIST_ROUTE = '/admin/firms';

/** 그 업체를 위 칸에 펼친 전화할 곳이다. */
export function buildCallListRoute(supplierPartyId: string): `/admin/firms?${string}` {
  return `${CALL_LIST_ROUTE}?${new URLSearchParams({ firm: supplierPartyId }).toString()}`;
}

/** 전국 업체를 견주어 담을 업체를 찾는 화면이다(#1676). */
export const FIRM_FIND_ROUTE = '/admin/firms/find';

/** 통화하면서 보는 글을 읽고 고치고 인쇄하는 화면이다(#1693). */
export const CALL_SCRIPT_ROUTE = '/admin/firms/script';

export type FirmRoute = `/admin/firms/${string}`;

/** 업체 한 곳 운영 화면이다(#712). 주소의 식별자는 eaT 업체의 내부 숫자 ID다 — 상호는 표시용이다(AGENTS 2). */
export function buildFirmRoute(supplierPartyId: string): FirmRoute {
  return `/admin/firms/${encodeURIComponent(supplierPartyId)}`;
}

/** 업체 한 곳 화면의 전화번호 판으로 바로 간다. 번호가 없는 업체의 `번호 적기`가 쓴다(#1689). */
export function buildFirmPhoneRoute(supplierPartyId: string): FirmRoute {
  return `${buildFirmRoute(supplierPartyId)}#${FIRM_PHONE_ANCHOR}`;
}

/** 업체와 통화하는 화면이다. 통화를 시작하면 생기는 통화 번호가 주소에 있어, 새로 고쳐도 같은 통화를 이어 적는다(#1693). */
export function buildFirmCallRoute(
  supplierPartyId: string,
  callId: string
): `/admin/firms/${string}/calls/${string}` {
  return `/admin/firms/${encodeURIComponent(supplierPartyId)}/calls/${encodeURIComponent(callId)}`;
}

const FIRM_CALL_PATH = /^\/admin\/firms\/[^/]+\/calls\/[^/]+$/u;

/** 통화 화면의 주소인지다. 운영 틀이 이 화면에서는 메뉴와 위 머리를 그리지 않는다. */
export function isFirmCallPath(pathname: string): boolean {
  return FIRM_CALL_PATH.test(pathname);
}

/** 전화번호 판의 요소 id다. */
export const FIRM_PHONE_ANCHOR = 'firm-phone';

export type FirmBrowseRoute = `/work?${string}`;

/** 운영자는 학습 업체·이용권과 상관없이 어느 업체 값이든 넣을 공고 업체 둘러보기로 본다(#251). */
export function buildFirmBrowseRoute(supplierPartyId: string): FirmBrowseRoute {
  return `/work?${new URLSearchParams({ firm: supplierPartyId }).toString()}`;
}

/** 업체 성적 화면이다. 기간 같은 검색 값은 그 화면의 `_utils/review-search`가 이 주소 뒤에 붙인다. */
export type FirmReviewRoute =
  | `/admin/firms/${string}/review`
  | `/admin/firms/${string}/review?${string}`;

/**
 * 운영자가 어느 업체의 지난 투찰과 그때의 eatbid 값을 보는 업체 성적 화면이다(#1176). 옛 성적 화면의 업체 모드(`/review?firm=`, #403)를
 * 운영 업체 화면 아래로 옮겼다. 이용권·학습 지정·연결 계정과 상관없이 어느 업체든 연다. 주소의 식별자는 업체의 내부 숫자 ID다(AGENTS 2).
 */
export function buildFirmReviewRoute(supplierPartyId: string): FirmReviewRoute {
  return `${buildFirmRoute(supplierPartyId)}/review`;
}

export type CollectionSourceRoute = `/admin/collection/${string}`;

/** 수집 관제 모드 상세로 간다(#576). 주소의 식별자는 `ingest.collection_source`의 숫자 ID다 — 모드 이름은 표시용이다(AGENTS 2). */
export function buildCollectionSourceRoute(collectionSourceId: string): CollectionSourceRoute {
  return `/admin/collection/${encodeURIComponent(collectionSourceId)}`;
}
