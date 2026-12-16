/**
 * @module 책임: 심화 분석 내 지역 탭으로 가는 주소(고른 참가제한지역·기간·사업장)를 만든다. 레일의 지역 줄과 전국 탭의 지역 링크가 같은
 * 주소를 쓴다.
 *
 * 주소의 지역은 참가제한지역 code value의 숫자 id다(AGENTS 2). 기본값(지난 12달·사업장 전체)은 주소에서 빼 같은 화면이 주소 둘을 갖지
 * 않게 한다. 이름은 읽는 쪽 parser(`shared/lib/analysis-search.ts`)와 같다.
 */
export type AnalysisRoute = '/analysis' | `/analysis?${string}`;

export interface AnalysisRouteInput {
  readonly areaId: string | null;
  readonly period: '12m' | '6m';
  readonly businessId: string | null;
}

export function buildAnalysisRoute(input: AnalysisRouteInput): AnalysisRoute {
  const params = new URLSearchParams();
  if (input.areaId !== null) params.set('r', input.areaId);
  if (input.period !== '12m') params.set('period', input.period);
  if (input.businessId !== null) params.set('biz', input.businessId);
  const query = params.toString();
  return query === '' ? '/analysis' : `/analysis?${query}`;
}
