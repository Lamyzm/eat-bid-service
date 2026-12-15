/**
 * @module 책임: 공고 상세 주소의 검색 상태(지난 낙찰 탭·고른 사업장·지난 낙찰 기간·끈 조건) nuqs parser를 소유한다. 다른 화면으로 가는 주소는
 * `routing`이 맡고, 여기는 이 화면 안에서만 바꾸는 상태다.
 */
import { AWARD_POINT_CONDITIONS, AWARD_POINT_PERIODS } from '@eatbid/contracts/api/v1/analysis';
import { parseAsArrayOf, parseAsString, parseAsStringLiteral } from 'nuqs/server';

export const PAST_VIEWS = ['past', 'winners'] as const;
export type PastView = (typeof PAST_VIEWS)[number];

/**
 * 조건은 늘 켜진 채로 시작한다(시안: `1년 · 하한율 90% · 기초금액 비슷한 공고`). 주소에는 끈 조건만 남겨 기본 화면의 주소가 짧다 —
 * 지역 점 조회(`listAreaAwardPoints`)의 `off`와 같은 뜻이라 화면과 서버가 같은 낱말로 조건을 주고받는다.
 */
export const auctionSearchParsers = {
  view: parseAsStringLiteral(PAST_VIEWS).withDefault('past'),
  biz: parseAsString,
  period: parseAsStringLiteral(AWARD_POINT_PERIODS).withDefault('12m'),
  off: parseAsArrayOf(parseAsStringLiteral(AWARD_POINT_CONDITIONS)).withDefault([])
};
