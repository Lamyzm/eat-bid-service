/**
 * @module 책임: 심화 분석 주소의 검색 값(기간·고른 사업장·고른 지역·펼친 시도)을 nuqs parser로 읽고 쓴다. 세 탭과 지역 상세가 같은 이름을
 * 써야 탭을 옮겨도 기간이 이어진다(09 §9.4 — `analysis/`는 layout뿐이라 사사 폴더를 나눠 쓸 수 없어 여기 둔다).
 */
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

/** 미리 고른 기간 둘이다. 계약의 기간(`12m`·`6m`)과 같은 글이다 — 서버가 12달까지만 세어 둔다(ADR 0121). */
export const ANALYSIS_PERIODS = ['12m', '6m'] as const;
export type AnalysisPeriod = (typeof ANALYSIS_PERIODS)[number];

export const ANALYSIS_PERIOD_LABEL: Record<AnalysisPeriod, string> = {
  '12m': '지난 12달',
  '6m': '지난 6달'
};

export const analysisSearchParsers = {
  /** 기간이다. 기본은 지난 12달이라 주소에 싣지 않는다. */
  period: parseAsStringLiteral(ANALYSIS_PERIODS).withDefault('12m'),
  /** 고른 사업장 id다. 비면 사업장 전체다. */
  biz: parseAsString,
  /** 고른 참가제한지역 code value id다. 비면 화면이 첫 지역을 고른다. */
  r: parseAsString,
  /** 전국 탭에서 펼친 시도(시도 전체 코드의 code value id)다. 시도 전체 제한 링크가 이 값으로 그 시도를 펼친 채로 연다. */
  sido: parseAsString
};

export interface AnalysisSearch {
  readonly period: AnalysisPeriod;
  readonly biz: string | null;
  readonly r: string | null;
  readonly sido: string | null;
}
