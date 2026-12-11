/**
 * @module 책임: 지역 분석(`/floor`)을 참가제한지역 하나로 여는 주소를 만든다. 머리 검색의 지역 줄과 검색 화면의 지역 표가 같은 주소를 쓴다.
 *
 * 주소의 식별자는 참가제한지역 코드값의 내부 숫자 id다(AGENTS 2·6). 공고지역 시군구 id가 아니다. 읽는 쪽 이름(`area`)은 지역 분석
 * segment의 parser가 소유하며, 그 segment의 시험이 이 함수의 결과를 되읽어 확인한다.
 */
export type AreaAnalysisRoute = `/floor?${string}`;

export function buildAreaAnalysisRoute(input: { readonly area: string }): AreaAnalysisRoute {
  return `/floor?${new URLSearchParams({ area: input.area }).toString()}`;
}
