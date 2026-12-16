/**
 * @module 책임: 학교 화면 주소의 검색 상태(고른 사업장·지난 공고 기간·하한율) nuqs parser를 소유한다. 사업장 이름은 주소를 만드는
 * `routing/school`과 같다.
 */
import { AWARD_POINT_PERIODS } from '@eatbid/contracts/api/v1/analysis';
import { parseAsString, parseAsStringLiteral } from 'nuqs/server';

export const schoolSearchParsers = {
  /** 고른 사업장 id다. 결과 화면의 `firm`과 같은 이름이다. 없거나 계정 사업장이 아니면 첫 사업장이다. */
  firm: parseAsString,
  /** 지난 공고 기간이다. 지역 낙찰 점(`listAreaAwardPoints`)의 기간과 같은 낱말이다. */
  period: parseAsStringLiteral(AWARD_POINT_PERIODS).withDefault('12m'),
  /** 고른 하한율(십진 글 `90.000`)이다. 없거나 이 학교에 없는 하한율이면 공고가 가장 많은 하한율이다. */
  rate: parseAsString
};
