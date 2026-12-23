import { describe, expect, test } from "bun:test";

import { openingDayV1Operations } from "./operations";
import { openingDayAuctionSchema, submittedAmountDeltasSchema } from "./opening-day.resource";

const krw = (amount: string) => ({ amount, currency: "KRW" });
const notice = {
  auctionId: "101",
  revisionId: "1101",
  displayBidNo: null,
  title: "합성 공고",
  organization: { organizationId: "301", label: "가온중학교" },
  itemLabel: null,
  sidoCodeValueId: "11",
  sigunguCodeValueId: null,
  scheduledOpeningAt: "2026-09-10T00:00:00Z",
  baseAmount: krw("10000000.00"),
  floorRate: { value: "90.000", unit: "percentage-points" },
};
const published = { plannedAmount: krw("9950000.00"), floor: null, bidderCount: 2, submittedAmountDeltas: "9000000,1000", belowFloorCount: null };

describe("개찰 하루 계약", () => {
  test("넣은 금액 글은 0 이상의 원 단위 십진수를 쉼표로 이은 것만 받는다", () => {
    for (const text of ["", "9012000", "9012000,1500,0,320", "9012000.5,0.25"]) expect(submittedAmountDeltasSchema.safeParse(text).success, text).toBe(true);
    for (const text of ["-1", "1e3", "1,,2", ",1", "1,", "1.234", "1 ,2", "1,-2", "NaN"]) {
      expect(submittedAmountDeltasSchema.safeParse(text).success, text).toBe(false);
    }
  });

  test("명단이 공개되지 않은 두 상태는 금액 칸을 하나라도 실으면 거절한다", () => {
    for (const state of ["scheduled", "roster-pending"]) {
      expect(openingDayAuctionSchema.safeParse({ state, ...notice }).success).toBe(true);
      for (const [key, value] of Object.entries({ ...published, award: { supplierPartyId: "7", name: "업체 가", submittedAmount: null } })) {
        expect(openingDayAuctionSchema.safeParse({ state, ...notice, [key]: value }).success, `${state}.${key}`).toBe(false);
      }
    }
  });

  test("공개된 상태는 금액 칸을 모두 싣고, 낙찰 업체는 낙찰에만 있다", () => {
    const award = { supplierPartyId: "7", name: null, submittedAmount: krw("9000000.00") };
    expect(openingDayAuctionSchema.safeParse({ state: "awarded", ...notice, ...published, award }).success).toBe(true);
    expect(openingDayAuctionSchema.safeParse({ state: "awarded", ...notice, ...published }).success).toBe(false);
    for (const state of ["failed", "unknown"]) {
      expect(openingDayAuctionSchema.safeParse({ state, ...notice, ...published }).success).toBe(true);
      expect(openingDayAuctionSchema.safeParse({ state, ...notice, ...published, award }).success).toBe(false);
      expect(openingDayAuctionSchema.safeParse({ state, ...notice }).success).toBe(false);
    }
  });

  test("경로는 날짜를 path로, 시도는 query로 받고 이름 대신 코드값 id만 받는다", () => {
    const operation = openingDayV1Operations.getOpeningDay;
    expect(operation.buildPath({ path: { day: "2026-09-10" }, query: {} })).toBe("/api/v1/opening-days/2026-09-10");
    expect(operation.buildPath({ path: { day: "2026-09-10" }, query: { sido: "11" } })).toBe("/api/v1/opening-days/2026-09-10?sido=11");
    expect(operation.pathSchema.safeParse({ day: "20260910" }).success).toBe(false);
    expect(operation.querySchema.safeParse({ sido: "경남" }).success).toBe(false);
  });
});
