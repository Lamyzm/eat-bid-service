/**
 * @module 책임: 심화 분석 주소의 검색 값(기간 3·6·12달, 사업장, 참가제한지역)을 nuqs parser로 읽고 같은 이름으로 주소를 다시 만든다.
 *
 * 읽는 쪽과 만드는 쪽을 한 파일에 둬 이름이 어긋나지 않게 한다. 기본값(6달·첫 사업장·내가 가장 많이 넣은 지역)은 주소에서 뺀다.
 */
import { parseAsNumberLiteral, parseAsString } from 'nuqs/server';

export const ANALYSIS_MONTHS = [3, 6, 12] as const;
export type AnalysisMonths = (typeof ANALYSIS_MONTHS)[number];
export const DEFAULT_ANALYSIS_MONTHS: AnalysisMonths = 6;

export const analysisSearchParsers = {
  months: parseAsNumberLiteral(ANALYSIS_MONTHS),
  business: parseAsString,
  area: parseAsString
};

export interface AnalysisSearch {
  readonly months: AnalysisMonths | null;
  readonly business: string | null;
  readonly area: string | null;
}

export type AnalysisRoute = '/floor' | `/floor?${string}`;

/** 내부 숫자 id 꼴(선행 0 없는 양의 10진)만 받는다. 주소에 남은 다른 값은 없는 것으로 읽는다. */
export function idOf(value: string | null): string | null {
  return value !== null && /^[1-9][0-9]{0,18}$/.test(value) ? value : null;
}

export function buildAnalysisRoute(input: {
  readonly months: AnalysisMonths;
  readonly business: string | null;
  readonly area: string | null;
}): AnalysisRoute {
  const query = new URLSearchParams();
  if (input.months !== DEFAULT_ANALYSIS_MONTHS) query.set('months', String(input.months));
  if (input.business !== null) query.set('business', input.business);
  if (input.area !== null) query.set('area', input.area);
  const text = query.toString();
  return text === '' ? '/floor' : `/floor?${text}`;
}
