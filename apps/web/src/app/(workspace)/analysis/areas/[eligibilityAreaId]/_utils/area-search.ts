/**
 * @module 책임: 지역 상세 주소의 검색 값 — 기간(세 탭과 같은 이름)·고른 사업장·조건 둘(하한율·기초금액 범위) — 을 nuqs parser로 읽고 쓰는
 * 이름과, 크게 보기 판이 닫을 때 다시 쓸 값을 소유한다.
 *
 * 조건은 축마다 값 하나다(계약 `areaConditionsQuerySchema`). 하한율은 소수 셋 글(`90.000`)이고 기초금액 범위는 계약의 칸 이름이다 — 화면
 * 라벨을 주소에 싣지 않는다(AGENTS 2).
 */
import { AREA_BASE_AMOUNT_BANDS, type AreaBaseAmountBand } from '@eatbid/contracts/api/v1/analysis';
import { createParser, parseAsStringLiteral } from 'nuqs/server';

import { analysisSearchParsers, type AnalysisPeriod } from '@/shared/lib/analysis-search';

/** 하한율 글이다. 소수 셋이 아니면 버린다 — 계약이 거절할 값을 주소에 남겨 화면이 깨지지 않게. */
const floorRateParser = createParser({
  parse: (value: string) => (/^\d{1,3}\.\d{3}$/.test(value) ? value : null),
  serialize: (value: string) => value
});

export const areaSearchParsers = {
  period: analysisSearchParsers.period,
  biz: analysisSearchParsers.biz,
  floor: floorRateParser,
  band: parseAsStringLiteral(AREA_BASE_AMOUNT_BANDS)
};

export interface AreaSearch {
  readonly period: AnalysisPeriod;
  readonly biz: string | null;
  readonly floor: string | null;
  readonly band: AreaBaseAmountBand | null;
}

/** 크게 보기 판 안에서 바꿀 수 있는 값은 없다(조건은 화면 띠에서 바꾼다). 판을 닫으면 열림만 지운다. */
export const AREA_EXPAND_KEEP = { keys: [], shallow: true } as const;
