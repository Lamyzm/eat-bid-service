/** @module 책임: 업체 값 비교 가운데 기록의 기간에 드는 달만 골라 합계를 내는 규칙을 소유한다(ADR 0163). */
import { kstMonth, type KstMonth } from "../../../procurement/domain/kst-month";

/** 셈한 결과가 아직 없는 것과, 결과는 있는데 이 업체가 견줄 공고에 넣지 않은 것을 가른다. */
export type RecordComparison =
  | { readonly status: "compared"; readonly total: ComparedCounts; readonly months: readonly ComparedMonth[] }
  | { readonly status: "not-published" }
  | { readonly status: "no-comparable-notice" };

export interface ComparedCounts {
  readonly comparedBidCount: number;
  readonly actualAwardCount: number;
  readonly eatbidAwardCount: number;
}

export interface ComparedMonth extends ComparedCounts {
  readonly month: KstMonth;
}

/** 지금 값을 정하는 방식을 고를 때 본 달은 넣지 않는다(ADR 0076 봉인된 확인 달). 업체에 내는 수는 고른 뒤의 달로만 견준다. */
const FIRST_COMPARED_MONTH = kstMonth("2026-05");

export function comparisonWithin(months: readonly ComparedMonth[], period: { readonly from: KstMonth; readonly through: KstMonth }): RecordComparison {
  const from = period.from > FIRST_COMPARED_MONTH ? period.from : FIRST_COMPARED_MONTH;
  const inside = months.filter(({ month }) => from <= month && month <= period.through);
  if (inside.length === 0) return { status: "no-comparable-notice" };
  const sum = (count: (month: ComparedMonth) => number): number => inside.reduce((total, month) => total + count(month), 0);
  return {
    status: "compared",
    total: {
      comparedBidCount: sum((month) => month.comparedBidCount),
      actualAwardCount: sum((month) => month.actualAwardCount),
      eatbidAwardCount: sum((month) => month.eatbidAwardCount),
    },
    months: inside,
  };
}
