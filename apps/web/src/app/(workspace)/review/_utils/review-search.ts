/**
 * @module 책임: 성적 화면 주소의 검색 값(달별 추이를 볼 기간 3·6·12달)을 nuqs parser로 읽고, 같은 이름으로 주소를 다시 만든다.
 *
 * 읽는 쪽과 만드는 쪽을 한 파일에 둬 이름이 어긋나지 않게 한다. 기본값(6달)은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
 */
import { parseAsNumberLiteral } from 'nuqs/server';

export const TREND_MONTHS = [3, 6, 12] as const;
export type TrendMonths = (typeof TREND_MONTHS)[number];
export const DEFAULT_TREND_MONTHS: TrendMonths = 6;

export const reviewSearchParsers = {
  months: parseAsNumberLiteral(TREND_MONTHS)
};

export interface ReviewSearch {
  readonly months: TrendMonths | null;
}

export type ReviewRoute = '/review' | `/review?${string}`;

/** 기간 고르개의 칸 하나다. */
export interface TrendOption {
  readonly months: TrendMonths;
  readonly href: ReviewRoute;
  readonly selected: boolean;
}

export function buildReviewRoute(months: TrendMonths): ReviewRoute {
  return months === DEFAULT_TREND_MONTHS ? '/review' : `/review?months=${months}`;
}
