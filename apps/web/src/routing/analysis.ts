/**
 * @module 책임: 지역 상세 주소를 만들고, 없어진 심화 분석 첫 주소(`/analysis`)가 갈 곳을 정한다.
 *
 * 주소의 지역은 참가제한지역 code value의 숫자 id다(AGENTS 2). 기본값(지난 12달)은 주소에서 빼 같은 화면이 주소 둘을 갖지 않게 한다.
 * 이름은 읽는 쪽 parser(`shared/lib/analysis-search.ts`)와 같다.
 */
import { DASHBOARD_HOME_PATH } from './dashboard';

/** 지역 상세 주소다. 기간이 기본(지난 12달)이면 싣지 않는다 — 고른 기간이 지역 상세로 이어진다. */
export type AreaDetailRoute = `/analysis/areas/${string}` | `/analysis/areas/${string}?${string}`;

export function buildAreaDetailRoute(input: {
  readonly areaId: string;
  readonly period: '12m' | '6m';
}): AreaDetailRoute {
  const base = `/analysis/areas/${input.areaId}` as const;
  return input.period === '12m' ? base : `${base}?period=${input.period}`;
}

/** 없어진 `내 지역` 화면의 주소다(#1509). */
export const RETIRED_ANALYSIS_PATH = '/analysis';

const AREA_ID = /^[1-9]\d{0,19}$/u;

/**
 * 옛 `내 지역` 주소가 갈 곳이다. 지역을 고른 주소(`r=<id>`)만 그 지역 상세로 가고 나머지는 홈이다. `next.config`의 redirect는 질의를
 * 떼지 못해 새 주소에 쓰이지 않는 `r`이 남으므로 proxy가 이 함수로 보낸다.
 */
export function movedAnalysisPath(search: URLSearchParams): string {
  const rest = new URLSearchParams(search);
  const areaId = rest.get('r');
  rest.delete('r');
  const base =
    areaId !== null && AREA_ID.test(areaId) ? `/analysis/areas/${areaId}` : DASHBOARD_HOME_PATH;
  const query = rest.toString();
  return query === '' ? base : `${base}?${query}`;
}
