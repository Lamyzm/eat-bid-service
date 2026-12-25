/**
 * @module 책임: 결과 화면으로 가는 주소(고른 사업장, 고른 달, 펼칠 칸)를 만든다. 머리 찾기 판의 내 사업장 줄, 홈과 학교 화면의 결과 링크가 쓴다(#1019, #1403).
 *
 * 사업장은 내부 숫자 id다(AGENTS 2). 이름은 읽는 쪽 parser(`results/_utils/results-search.ts`의 `biz`)와 같다. 사업장 전체는 기본값이라 주소에서 뺀다.
 */
export type ResultsRoute = '/results' | `/results?${string}`;

/** 달은 `YYYY-MM`이고 읽는 쪽 parser 이름(`m`)과 같다. 고르지 않으면 이번 달이 기본이라 주소에서 뺀다. */
export function buildResultsRoute(input: {
  /** 비면 계정의 모든 사업장이다. */
  readonly businessIds: readonly string[];
  readonly month?: string | null;
  /** 펼친 채로 열 칸이다. 칸 이름은 결과 화면의 `_replay/utils/tile`이 정한다. */
  readonly open?: 'model';
}): ResultsRoute {
  const params = new URLSearchParams();
  if (input.month !== undefined && input.month !== null) params.set('m', input.month);
  if (input.open !== undefined) params.set('open', input.open);
  if (input.businessIds.length > 0) params.set('biz', input.businessIds.join(','));
  const query = params.toString();
  return query === '' ? '/results' : `/results?${query}`;
}
