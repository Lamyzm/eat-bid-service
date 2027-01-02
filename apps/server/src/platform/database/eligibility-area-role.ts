/** @module 책임: 공고 개정본에 붙은 코드 가운데 참가제한지역 축을 가리키는 role 값을 모든 모듈의 조회가 함께 쓰도록 한곳에 둔다. */

/**
 * `core.auction_revision_code_value.role` 중 참가제한지역 축의 값이다. 같은 표에 공고지역(`location_sido`·`location_sigungu`)도 함께 있어 role을
 * 걸지 않으면 두 체계가 한 조회에서 섞인다(AGENTS 6).
 */
export const ELIGIBILITY_AREA_ROLE = "eligibility_area";
