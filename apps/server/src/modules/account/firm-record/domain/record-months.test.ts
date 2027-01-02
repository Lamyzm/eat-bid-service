import { expect, test } from "bun:test";
import { canonicalDecimal } from "@eatbid/domain";

import { kstMonth } from "../../../procurement/domain/kst-month";
import { AVERAGE_SCALE } from "../../../procurement/shared/firm-period/domain/firm-period-totals";
import { everyMonth } from "./record-months";

test("넣은 공고가 없는 달은 0건으로 채워 기간의 모든 달을 차례로 준다", () => {
  const counted = { month: kstMonth("2026-03"), bidCount: 7, awardedCount: 1, belowFloorCount: 3, averageAwardCount: canonicalDecimal("0.310000000000", AVERAGE_SCALE) };
  const months = everyMonth([counted], { from: kstMonth("2026-02"), through: kstMonth("2027-01") });
  expect(months.map(({ month }) => month)).toEqual([
    "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01",
  ] as never);
  expect(months[1]).toEqual(counted);
  expect(months[0]).toEqual({ month: kstMonth("2026-02"), bidCount: 0, awardedCount: 0, belowFloorCount: 0, averageAwardCount: canonicalDecimal("0.000000000000", AVERAGE_SCALE) });
});
