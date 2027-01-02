/** @module 책임: eatbid 값으로 넣었을 때와 견준 달들을 늘어난 달, 같은 달, 줄어든 달로 세고 비교에서 뺀 공고 수를 낸다(ADR 0163). */
import type { FirmRecordComparison, FirmRecordTotals } from '@eatbid/contracts/api/v1/firm-records';

export type ComparedRecord = Extract<FirmRecordComparison, { status: 'compared' }>;

export function monthChanges(months: ComparedRecord['months']): {
  readonly more: number;
  readonly same: number;
  readonly fewer: number;
} {
  const changes = months.map(({ actualAwardCount, eatbidAwardCount }) =>
    Math.sign(eatbidAwardCount - actualAwardCount)
  );
  const countOf = (sign: number) => changes.filter((change) => change === sign).length;
  return { more: countOf(1), same: countOf(0), fewer: countOf(-1) };
}

/** 기록에는 있고 비교에는 없는 공고다. 두 수는 따로 발행되므로 비교가 더 많으면 뺀 공고를 말하지 않는다. */
export function leftOutNotices(
  totals: FirmRecordTotals,
  compared: ComparedRecord['total']
): { readonly bidCount: number; readonly awardedCount: number } | null {
  const bidCount = totals.bidCount - compared.comparedBidCount;
  const awardedCount = totals.awardedCount - compared.actualAwardCount;
  return bidCount > 0 && awardedCount >= 0 ? { bidCount, awardedCount } : null;
}
