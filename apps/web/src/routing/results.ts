/**
 * @module 책임: 결과 화면으로 가는 주소(고른 사업장 하나)를 만든다. 머리 찾기 판의 내 사업장 줄이 쓴다(#1019).
 *
 * 사업장은 내부 숫자 id다(AGENTS 2). 이름은 읽는 쪽 parser(`results/_utils/results-search.ts`의 `biz`)와 같다. 사업장 전체는 기본값이라 주소에서 뺀다.
 */
export type ResultsRoute = '/results' | `/results?${string}`;

export function buildResultsRoute(input: { readonly businessId: string | null }): ResultsRoute {
  if (input.businessId === null) return '/results';
  return `/results?${new URLSearchParams({ biz: input.businessId }).toString()}`;
}
