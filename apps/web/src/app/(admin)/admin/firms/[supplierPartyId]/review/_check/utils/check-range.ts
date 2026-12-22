/**
 * @module 책임: 다시 계산한 성적의 기간 단추가 가는 주소와 직접 고르기 폼이 조회할 때 함께 싣는 값(둘러보는 업체·달별 추이 기간)을 운영 업체 성적 화면 주소
 * (`buildReviewRoute`)로 정한다(#1041). 범위를 읽는 규칙과 기간 단추의 꼴은 operator-firm-review capability가 소유한다.
 */
import type { Temporal } from '@eatbid/domain';

import {
  presentCheckRange as presentRange,
  type CheckRange,
  type CheckRangeView as RangeView
} from '@/capabilities/operator-firm-review';

import {
  buildReviewRoute,
  type TrendMonths
} from '@/app/(admin)/admin/firms/[supplierPartyId]/review/_utils/review-search';

export interface CheckRangeView extends RangeView {
  /** 직접 고르기가 주소에 함께 실을 값(둘러보는 업체·달별 추이 기간)이다. */
  readonly firmId: string;
  readonly trendMonths: TrendMonths;
}

export function presentCheckRange(input: {
  readonly current: Temporal.PlainYearMonth;
  readonly range: CheckRange;
  readonly firmId: string;
  readonly trendMonths: TrendMonths;
}): CheckRangeView {
  const view = presentRange({
    current: input.current,
    range: input.range,
    hrefOf: (preset) =>
      buildReviewRoute({
        firmId: input.firmId,
        months: input.trendMonths,
        checkFrom: preset.isDefault ? null : preset.from,
        checkTo: preset.isDefault ? null : preset.to
      })
  });
  return { ...view, firmId: input.firmId, trendMonths: input.trendMonths };
}
