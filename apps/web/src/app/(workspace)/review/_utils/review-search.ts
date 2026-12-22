/**
 * @module 책임: 성적 화면 주소의 검색 값(달별 추이를 볼 기간 3·6·12달, 고른 사업장 id, 운영자가 둘러보는 업체 id, 다시 계산한 성적의
 * 개찰 달 범위)을 nuqs parser로 읽고,
 * 같은 이름으로 주소를 다시 만든다.
 *
 * 읽는 쪽과 만드는 쪽을 한 파일에 둬 이름이 어긋나지 않게 한다. 기본값(6달·전체)은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게
 * 한다. 사업장은 이름이 아니라 등록 사업장 id(숫자 문자열)로 싣는다(정언명령 2).
 */
import { parseAsNumberLiteral, parseAsString } from 'nuqs/server';

import { firmSearchParsers } from '@/capabilities/operator-firm-browse';
import {
  DEFAULT_TREND_MONTHS,
  TREND_MONTHS,
  type TrendMonths,
  type TrendOption
} from '@/entities/auction-ledger/utils/present-trend';

// 기간 값(3·6·12달)과 기간 고르개 칸의 꼴은 달별 추이를 만드는 장부 entity가 소유한다. 주소 쪽에서 쓰는 자리를 지키려고 다시 내보낸다.
export { DEFAULT_TREND_MONTHS, TREND_MONTHS, type TrendMonths, type TrendOption };

export const reviewSearchParsers = {
  months: parseAsNumberLiteral(TREND_MONTHS),
  business: parseAsString,
  // 월별 보고의 개찰 달(`YYYY-MM`)이다(#1147). 없거나 창 밖이면 조립이 지난달로 읽는다.
  month: parseAsString,
  // 다시 계산한 성적을 볼 개찰 달 범위다(#1041). 둘 다 없으면 지난 1년이다. 형식이 틀리면 조립이 지난 1년으로 읽는다.
  checkFrom: parseAsString,
  checkTo: parseAsString,
  // 업체 막대가 넣을 공고와 같은 이름으로 주소를 바꾼다(#403).
  ...firmSearchParsers
};

export interface ReviewSearch {
  readonly months: TrendMonths | null;
  /** 고른 사업장 id다. null이면 고르지 않은 것이다(사업장이 여럿이면 전체). 목록에 없는 id는 조립이 가른다. */
  readonly business: string | null;
  /** 월별 보고의 개찰 달(`YYYY-MM`)이다. 없으면 지난달이다. 형식이 틀리거나 창 밖이면 조립이 지난달로 읽는다. */
  readonly month?: string | null;
  /** 운영자가 둘러보는 eaT 업체 id다. 운영자가 아니면 조립이 읽지 않는다. 없으면 고르지 않은 것이다. */
  readonly firm?: string | null;
  /** 다시 계산한 성적의 개찰 달 범위(`YYYY-MM`)다. 운영자가 업체를 둘러볼 때만 읽는다. */
  readonly checkFrom?: string | null;
  readonly checkTo?: string | null;
}

export type ReviewRoute = '/review' | `/review?${string}`;

export function buildReviewRoute(search: {
  readonly months: TrendMonths;
  readonly business: string | null;
  readonly month?: string | null;
  readonly firm?: string | null;
  readonly checkFrom?: string | null;
  readonly checkTo?: string | null;
}): ReviewRoute {
  const query = new URLSearchParams();
  if (search.business !== null) query.set('business', search.business);
  if (search.month !== undefined && search.month !== null) query.set('month', search.month);
  if (search.firm !== undefined && search.firm !== null) query.set('firm', search.firm);
  if (search.months !== DEFAULT_TREND_MONTHS) query.set('months', String(search.months));
  if (search.checkFrom !== undefined && search.checkFrom !== null)
    query.set('checkFrom', search.checkFrom);
  if (search.checkTo !== undefined && search.checkTo !== null) query.set('checkTo', search.checkTo);
  const text = query.toString();
  return text === '' ? '/review' : `/review?${text}`;
}
