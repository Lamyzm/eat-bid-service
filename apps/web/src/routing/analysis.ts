/**
 * @module 책임: 심화 분석 내 지역 탭과 지역 상세로 가는 주소(고른 참가제한지역·기간·사업장)를 만든다. 레일의 지역 줄과 전국 탭의 지역 링크가 같은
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

/** 지역 상세 주소다. 기간이 기본(지난 12달)이면 싣지 않는다 — 탭에서 고른 기간이 지역 상세로 이어진다. */
export type AreaDetailRoute = `/analysis/areas/${string}` | `/analysis/areas/${string}?${string}`;

export function buildAreaDetailRoute(input: {
  readonly areaId: string;
  readonly period: '12m' | '6m';
}): AreaDetailRoute {
  const base = `/analysis/areas/${input.areaId}` as const;
  return input.period === '12m' ? base : `${base}?period=${input.period}`;
}

/** 전국 탭 주소다. 시도(시도 전체 코드의 code value id)를 주면 그 시도를 펼친 채로 연다 — 지역 상세 빵부스러기의 시도 조각이 쓴다. */
export type NationalRoute = '/analysis/national' | `/analysis/national?${string}`;

export function buildNationalRoute(input: { readonly sidoId: string | null }): NationalRoute {
  if (input.sidoId === null) return '/analysis/national';
  return `/analysis/national?${new URLSearchParams({ sido: input.sidoId }).toString()}`;
}
