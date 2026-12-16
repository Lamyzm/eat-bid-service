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

/**
 * 전국 낙찰 옅은 점의 켜고 끄기다. 화면 안 그림(`bg`)은 값이 없으면 끔이고 `on`만 싣는다. 크게 보기 판(`bgp`)은 값이 없으면 켬이고 `off`만
 * 싣는다. 두 그림은 열쇠를 나눠 쓰지 않는다 — 판에서 끈 것이 닫은 뒤 작은 그림에 몰래 남지 않게(#1044 리뷰).
 */
export const NATIONAL_HAZE_ON = ['on'] as const;
export const NATIONAL_HAZE_OFF = ['off'] as const;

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
  /** 화면 안 그림의 전국 낙찰 옅은 점 켬이다. */
  bg: parseAsStringLiteral(NATIONAL_HAZE_ON),
  /** 크게 보기 판의 전국 낙찰 옅은 점 끔이다. 판을 닫으면 지운다. */
  bgp: parseAsStringLiteral(NATIONAL_HAZE_OFF),
  /** 크게 보기 판의 전국 낙찰 품목 거름이다. 비면 품목 전체다. 판을 닫으면 지운다. */
  bgi: parseAsArrayOf(parseAsStringLiteral(NATIONAL_ITEM_TOKENS)).withDefault([]),
  /**
   * 크게 보기 판의 전국 낙찰 지역 거름이다. `s<시도 id>` 또는 `a<참가제한지역 id>`이고 비면 지역 전체다. 판을 닫으면 지운다. 꼴은
   * `_past/utils/national-filter`가 읽는다.
   */
  bgr: parseAsString
};

/**
 * 지난 공고 크게 보기 판 안에서 바꿀 수 있는 검색 값이다. 보기·기간·하한율은 닫아도 화면에 남고(화면 안에서 거르는 값이라 서버를 다시 읽지
 * 않는다), 전국 낙찰 켜고 끄기·거름은 판 안에서만 살아 닫으면 지운다 — 화면 안 그림은 늘 거름 없는 전국을 그린다(#1044 리뷰).
 */
export const PAST_EXPAND_KEEP = {
  keys: ['plot', 'period', 'rate'],
  shallow: true,
  drop: ['bgp', 'bgi', 'bgr']
} as const;
