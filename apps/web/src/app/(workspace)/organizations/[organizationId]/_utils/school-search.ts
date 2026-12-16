/**
 * @module 책임: 학교 화면 주소의 검색 상태(고른 사업장·지난 공고 기간·하한율·지난 공고 그림 보기·전국 낙찰 옅은 점의 켜고 끄기와 거름) nuqs
 * parser와 크게 보기 판이 닫을 때 다시 쓸 검색 값 목록을 소유한다. 사업장 이름은 주소를 만드는 `routing/school`과 같다.
 */
import { AWARD_POINT_PERIODS } from '@eatbid/contracts/api/v1/analysis';
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from 'nuqs/server';

/** 지난 공고 그림 보기다. `dots`는 공고별 점, `gap`은 공고마다 내 값과 낙찰 값을 잇는 차이 그림이다. */
export const PAST_PLOT_VIEWS = ['dots', 'gap'] as const;
export type PastPlotView = (typeof PAST_PLOT_VIEWS)[number];

/** 전국 낙찰 옅은 점의 켜고 끄기다. 값이 없으면 화면 안 그림은 끔, 크게 보기 판은 켬으로 읽는다(#998 PR③). */
export const NATIONAL_HAZE_STATES = ['on', 'off'] as const;

/** 전국 낙찰 품목 칸이다. 원자 여덟과 원문이 품목으로 참가를 제한하지 않은 공고(`unrestricted`)다. */
export const NATIONAL_ITEM_TOKENS = [...AUCTION_ITEM_ATOMS, 'unrestricted'] as const;
export type NationalItemToken = (typeof NATIONAL_ITEM_TOKENS)[number];

export const schoolSearchParsers = {
  /** 고른 사업장 id다. 결과 화면의 `firm`과 같은 이름이다. 없거나 계정 사업장이 아니면 첫 사업장이다. */
  firm: parseAsString,
  /** 지난 공고 기간이다. 지역 낙찰 점(`listAreaAwardPoints`)의 기간과 같은 낱말이다. */
  period: parseAsStringLiteral(AWARD_POINT_PERIODS).withDefault('12m'),
  /** 고른 하한율(십진 글 `90.000`)이다. 없거나 이 학교에 없는 하한율이면 공고가 가장 많은 하한율이다. */
  rate: parseAsString,
  /** 지난 공고 그림 보기다. 기본은 공고별 점이라 주소에 싣지 않는다. */
  plot: parseAsStringLiteral(PAST_PLOT_VIEWS).withDefault('dots'),
  /** 전국 낙찰 옅은 점 켜고 끄기다. 판 안 기본(켬)과 화면 안 기본(끔)이 달라 기본 값을 두지 않고 비어 있음도 읽는다. */
  bg: parseAsStringLiteral(NATIONAL_HAZE_STATES),
  /** 전국 낙찰 품목 거름이다. 비면 모든 품목이다. */
  bgi: parseAsArrayOf(parseAsStringLiteral(NATIONAL_ITEM_TOKENS)).withDefault([]),
  /** 전국 낙찰 지역 거름이다. `s<시도 id>` 또는 `a<참가제한지역 id>`이고 비면 전국이다. 꼴은 `_past/utils/national-filter`가 읽는다. */
  bgr: parseAsString
};

/**
 * 지난 공고 크게 보기 판 안에서 바꿀 수 있는 검색 값(보기·기간·하한율·전국 낙찰 켜고 끄기와 거름)이다. 학교 값은 화면 안에서 거르고 전국 점은
 * 브라우저가 다시 읽으므로 서버 화면을 다시 읽지 않는다.
 */
export const PAST_EXPAND_KEEP = {
  keys: ['plot', 'period', 'rate', 'bg', 'bgi', 'bgr'],
  shallow: true
} as const;
