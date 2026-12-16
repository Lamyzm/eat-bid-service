/**
 * @module 책임: 넣을 공고 화면으로 가는 주소(고른 참가제한지역)를 만든다. 심화 분석 지역 판의 `열린 공고 모두 보기`가 그 지역으로 거른
 * 넣을 공고를 연다.
 *
 * 이름은 넣을 공고 화면의 parser(`work/_utils/work-search.ts`의 `area`)와 같다. 지역은 참가제한지역 code value의 숫자 id다(AGENTS 2).
 */
export type WorkRoute = '/work' | `/work?${string}`;

export function buildWorkRoute(input: { readonly areaIds: readonly string[] }): WorkRoute {
  if (input.areaIds.length === 0) return '/work';
  return `/work?${new URLSearchParams({ area: input.areaIds.join(',') }).toString()}`;
}
