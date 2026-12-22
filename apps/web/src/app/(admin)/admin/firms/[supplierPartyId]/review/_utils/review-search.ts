/**
 * @module 책임: 업체 성적 화면 주소의 검색 값(달별 추이를 볼 기간 3·6·12달, 다시 계산한 성적의 개찰 달 범위)을 nuqs parser로 읽고, 같은
 * 이름으로 주소를 다시 만든다.
 *
 * 읽는 쪽과 만드는 쪽을 한 파일에 둬 이름이 어긋나지 않게 한다. 기본값(6달)은 주소에서 뺀다 — 같은 화면이 두 주소를 갖지 않게 한다.
 * 업체는 검색 값이 아니라 주소 경로의 내부 숫자 ID가 정한다(정언명령 2, `buildFirmReviewRoute`).
 */
import { parseAsNumberLiteral, parseAsString } from 'nuqs/server';

import {
  DEFAULT_TREND_MONTHS,
  TREND_MONTHS,
  type TrendMonths,
  type TrendOption
} from '@/entities/auction-ledger/utils/present-trend';
import { buildFirmReviewRoute, type FirmReviewRoute } from '@/routing/admin';

// 기간 값(3·6·12달)과 기간 고르개 칸의 꼴은 달별 추이를 만드는 장부 entity가 소유한다. 주소 쪽에서 쓰는 자리를 지키려고 다시 내보낸다.
export { DEFAULT_TREND_MONTHS, TREND_MONTHS, type TrendMonths, type TrendOption };

export const reviewSearchParsers = {
  months: parseAsNumberLiteral(TREND_MONTHS),
  // 다시 계산한 성적을 볼 개찰 달 범위다(#1041). 둘 다 없으면 지난 1년이다. 형식이 틀리면 조립이 지난 1년으로 읽는다.
  checkFrom: parseAsString,
  checkTo: parseAsString
};

export interface ReviewSearch {
  readonly months: TrendMonths | null;
  /** 다시 계산한 성적의 개찰 달 범위(`YYYY-MM`)다. */
  readonly checkFrom?: string | null;
  readonly checkTo?: string | null;
}

export type ReviewRoute = FirmReviewRoute;

export function buildReviewRoute(search: {
  readonly firmId: string;
  readonly months: TrendMonths;
  readonly checkFrom?: string | null;
  readonly checkTo?: string | null;
}): ReviewRoute {
  const query = new URLSearchParams();
  if (search.months !== DEFAULT_TREND_MONTHS) query.set('months', String(search.months));
  if (search.checkFrom !== undefined && search.checkFrom !== null)
    query.set('checkFrom', search.checkFrom);
  if (search.checkTo !== undefined && search.checkTo !== null) query.set('checkTo', search.checkTo);
  const text = query.toString();
  const base = buildFirmReviewRoute(search.firmId);
  return text === '' ? base : `${base}?${text}`;
}
