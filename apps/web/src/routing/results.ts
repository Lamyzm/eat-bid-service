/**
 * @module 책임: 결과 화면으로 가는 주소(고른 사업장 하나, 고른 달)를 만든다. 머리 찾기 판의 내 사업장 줄과 성적 달별 표의 달 고리가 쓴다(#1019).
 *
 * 사업장은 내부 숫자 id다(AGENTS 2). 이름은 읽는 쪽 parser(`results/_utils/results-search.ts`의 `biz`)와 같다. 사업장 전체는 기본값이라 주소에서 뺀다.
 */
export type ResultsRoute = '/results' | `/results?${string}`;

/** 달은 `YYYY-MM`이고 읽는 쪽 parser 이름(`m`)과 같다. 고르지 않으면 이번 달이 기본이라 주소에서 뺀다. */
export function buildResultsRoute(input: {
  readonly businessId: string | null;
  readonly month?: string | null;
}): ResultsRoute {
  const params = new URLSearchParams();
  if (input.month !== undefined && input.month !== null) params.set('m', input.month);
  if (input.businessId !== null) params.set('biz', input.businessId);
  const query = params.toString();
  return query === '' ? '/results' : `/results?${query}`;
}
