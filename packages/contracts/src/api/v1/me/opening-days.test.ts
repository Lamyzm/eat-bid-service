import { describe, expect, test } from "bun:test";

import { myOpeningDayV1Operations } from "./opening-days.operations";
import { myOpeningDaysV1ResponseSchema, myOpeningDayV1ResponseSchema } from "./opening-days.response";

const value = { rate: { value: "89.6000", unit: "percentage-points" }, amount: { amount: "8960000.00", currency: "KRW" } };
const row = {
  auctionId: "101",
  businessId: "1",
  representative: true,
  submittedAmount: { amount: "8960000.00", currency: "KRW" },
  awardedAmount: { amount: "8959900.00", currency: "KRW" },
  rank: 2,
  own: { value, belowFloor: false, won: false },
  result: "above-floor",
  replay: { state: "none", reason: "not-computed" },
};
const response = {
  asOf: "2026-09-10T05:00:00Z",
  calculationVersion: "ledger-1",
  day: "2026-09-10",
  basis: { roundSummaryBuildId: "610", replayBuild: null },
  rows: [row],
};

describe("내 개찰 하루 계약", () => {
  test("내가 넣은 값과 결과, 다시 계산한 값을 한 줄에 싣고 이용권을 묻는 칸이 없다", () => {
    expect(myOpeningDayV1ResponseSchema.safeParse(response).success).toBe(true);
    expect(myOpeningDayV1ResponseSchema.safeParse({ ...response, rows: [{ ...row, pass: "active" }] }).success).toBe(false);
  });

  test("넣은 값이 없는 줄은 거절한다 — 내 사업장이 넣은 공고만 이 응답에 있다", () => {
    expect(myOpeningDayV1ResponseSchema.safeParse({ ...response, rows: [{ ...row, own: null }] }).success).toBe(false);
  });

  test("사업장을 고르는 입력이 없다 — 남의 사업장 id로 물을 길을 만들지 않는다", () => {
    const operation = myOpeningDayV1Operations.getMyOpeningDay;
    expect(operation.buildPath({ path: { day: "2026-09-10" } })).toBe("/api/v1/me/opening-days/2026-09-10");
  });

  test("목록은 날과 시도마다 내 공고 수만 싣고 사업장 여럿으로 좁힐 수 있다", () => {
    const days = [{ day: "2026-09-10", total: 2, bySido: [{ sidoCodeValueId: "11", count: 2 }] }];
    const list = {
      asOf: "2026-09-10T05:00:00Z", calculationVersion: "opening-day-1", basis: { roundSummaryBuildId: "610" },
      from: "2025-09-10", to: "2026-09-10", days, regions: [],
    };
    expect(myOpeningDaysV1ResponseSchema.safeParse(list).success).toBe(true);
    expect(myOpeningDaysV1ResponseSchema.safeParse({ ...list, days: [{ ...days[0], awardedCount: 1 }] }).success).toBe(false);
    const operation = myOpeningDayV1Operations.listMyOpeningDays;
    expect(operation.buildPath({ query: { businessId: ["3", "4"] } })).toBe("/api/v1/me/opening-days?businessId=3&businessId=4");
    expect(operation.querySchema.safeParse({ businessId: "3" }).data).toEqual({ businessId: ["3"] });
  });
});
