/**
 * @module 책임: 성적 화면 주소의 검색 값(달별 추이를 볼 기간 3·6·12달, 고른 사업장 id, 운영자가 둘러보는 업체 id)을 nuqs parser로 읽고,
 * 같은 이름으로 주소를 다시 만든다.
 *
 * 읽는 쪽과 만드는 쪽을 한 파일에 둬 이름이 어긋나지 않게 한다. 기본값(6달·전체)은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게
 * 한다. 사업장은 이름이 아니라 등록 사업장 id(숫자 문자열)로 싣는다(정언명령 2).
 */
import { parseAsNumberLiteral, parseAsString } from 'nuqs/server';

import { firmSearchParsers } from '@/capabilities/operator-firm-browse';

export const TREND_MONTHS = [3, 6, 12] as const;
export type TrendMonths = (typeof TREND_MONTHS)[number];
export const DEFAULT_TREND_MONTHS: TrendMonths = 6;

export const reviewSearchParsers = {
  months: parseAsNumberLiteral(TREND_MONTHS),
  business: parseAsString,
  // 업체 막대가 넣을 공고와 같은 이름으로 주소를 바꾼다(#403).
  ...firmSearchParsers
};

export interface ReviewSearch {
  readonly months: TrendMonths | null;
  /** 고른 사업장 id다. null이면 고르지 않은 것이다(사업장이 여럿이면 전체). 목록에 없는 id는 조립이 가른다. */
  readonly business: string | null;
  /** 운영자가 둘러보는 eaT 업체 id다. 운영자가 아니면 조립이 읽지 않는다. 없으면 고르지 않은 것이다. */
  readonly firm?: string | null;
}

export type ReviewRoute = '/review' | `/review?${string}`;

/** 기간 고르개의 칸 하나다. */
export interface TrendOption {
  readonly months: TrendMonths;
  readonly href: ReviewRoute;
  readonly selected: boolean;
}

export function buildReviewRoute(search: {
  readonly months: TrendMonths;
  readonly business: string | null;
  readonly firm?: string | null;
}): ReviewRoute {
  const query = new URLSearchParams();
  if (search.business !== null) query.set('business', search.business);
  if (search.firm !== undefined && search.firm !== null) query.set('firm', search.firm);
  if (search.months !== DEFAULT_TREND_MONTHS) query.set('months', String(search.months));
  const text = query.toString();
  return text === '' ? '/review' : `/review?${text}`;
}
