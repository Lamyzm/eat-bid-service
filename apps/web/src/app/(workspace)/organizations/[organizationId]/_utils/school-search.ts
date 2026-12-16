/**
 * @module 책임: 학교 화면 주소의 검색 상태(고른 사업장·지난 공고 기간·하한율·지난 공고 그림 보기) nuqs parser와 크게 보기 판이 닫을 때 다시 쓸
 * 검색 값 목록을 소유한다. 사업장 이름은 주소를 만드는
 * `routing/school`과 같다.
 */
import { AWARD_POINT_PERIODS } from '@eatbid/contracts/api/v1/analysis';
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

/** 지난 공고 그림 보기다. `dots`는 공고별 점, `gap`은 공고마다 내 값과 낙찰 값을 잇는 차이 그림이다. */
export const PAST_PLOT_VIEWS = ['dots', 'gap'] as const;
export type PastPlotView = (typeof PAST_PLOT_VIEWS)[number];

export const schoolSearchParsers = {
  /** 고른 사업장 id다. 결과 화면의 `firm`과 같은 이름이다. 없거나 계정 사업장이 아니면 첫 사업장이다. */
  firm: parseAsString,
  /** 지난 공고 기간이다. 지역 낙찰 점(`listAreaAwardPoints`)의 기간과 같은 낱말이다. */
  period: parseAsStringLiteral(AWARD_POINT_PERIODS).withDefault('12m'),
  /** 고른 하한율(십진 글 `90.000`)이다. 없거나 이 학교에 없는 하한율이면 공고가 가장 많은 하한율이다. */
  rate: parseAsString,
  /** 지난 공고 그림 보기다. 기본은 공고별 점이라 주소에 싣지 않는다. */
  plot: parseAsStringLiteral(PAST_PLOT_VIEWS).withDefault('dots')
};

/** 지난 공고 크게 보기 판 안에서 바꿀 수 있는 검색 값(보기·기간·하한율)이다. 모두 화면 안에서 거르는 값이라 서버를 다시 읽지 않는다. */
export const PAST_EXPAND_KEEP = { keys: ['plot', 'period', 'rate'], shallow: true } as const;
