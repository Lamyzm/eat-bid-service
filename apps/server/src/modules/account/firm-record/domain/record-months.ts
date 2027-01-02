/** @module 책임: 기록의 기간에 드는 달을 빠짐없이 늘어놓는 규칙을 소유한다(ADR 0163). */
import { canonicalDecimal } from "@eatbid/domain";

import { kstMonthsBetween, type KstMonth } from "../../../procurement/domain/kst-month";
import type { FirmMonthCounts } from "../../../procurement/shared/firm-period/domain/firm-month-counts";
import { AVERAGE_SCALE } from "../../../procurement/shared/firm-period/domain/firm-period-totals";

const NONE = canonicalDecimal(`0.${"0".repeat(AVERAGE_SCALE)}`, AVERAGE_SCALE);

/** 넣은 공고가 없는 달은 0건으로 채운다. 결과를 모르는 것이 아니라 세어 보니 없는 것이다. */
export function everyMonth(counted: readonly FirmMonthCounts[], period: { readonly from: KstMonth; readonly through: KstMonth }): readonly FirmMonthCounts[] {
  const found = new Map(counted.map((month) => [month.month, month]));
  return kstMonthsBetween(period.from, period.through).map((month) =>
    found.get(month) ?? { month, bidCount: 0, awardedCount: 0, belowFloorCount: 0, averageAwardCount: NONE });
}
