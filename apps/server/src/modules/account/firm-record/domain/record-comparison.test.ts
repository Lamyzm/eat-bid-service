import { describe, expect, test } from "bun:test";

import { kstMonth } from "../../../procurement/domain/kst-month";
import { comparisonWithin } from "./record-comparison";

const month = (name: string, comparedBidCount: number, actualAwardCount: number, eatbidAwardCount: number) =>
  ({ month: kstMonth(name), comparedBidCount, actualAwardCount, eatbidAwardCount });
const year = { from: kstMonth("2026-01"), through: kstMonth("2026-12") };

describe("기록에 싣는 비교의 달", () => {
  test("값을 정하는 방식을 고를 때 본 달과 기간 밖의 달은 빼고, 남은 달로만 합계를 낸다", () => {
    const months = [month("2026-04", 100, 9, 9), month("2026-05", 10, 1, 2), month("2026-12", 20, 0, 1), month("2027-01", 50, 5, 5)];
    expect(comparisonWithin(months, year)).toEqual({
      status: "compared",
      total: { comparedBidCount: 30, actualAwardCount: 1, eatbidAwardCount: 3 },
      months: [month("2026-05", 10, 1, 2), month("2026-12", 20, 0, 1)],
    });
    // 기록의 기간이 더 늦게 시작하면 그 달부터다.
    expect(comparisonWithin(months, { from: kstMonth("2026-06"), through: kstMonth("2027-05") })).toMatchObject({
      total: { comparedBidCount: 70 },
      months: [{ month: "2026-12" }, { month: "2027-01" }],
    });
  });

  test("남은 달이 없으면 0건으로 견준 것이 아니라 견줄 공고가 없는 것이다", () => {
    expect(comparisonWithin([month("2026-04", 100, 9, 9)], year)).toEqual({ status: "no-comparable-notice" });
  });
});
