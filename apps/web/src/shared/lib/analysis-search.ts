/**
 * @module 책임: 지역 상세 주소의 검색 값(기간·고른 사업장)을 nuqs parser로 읽고 쓴다.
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
  biz: parseAsString
};
