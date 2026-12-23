import { describe, expect, test } from "bun:test";

import { openingDaysV1ResponseSchema } from "./list-opening-days.response";
import { openingDayV1Operations } from "./operations";
import { floorGapPointsSchema, openingDayAuctionSchema, openingDaySidoCountsSchema } from "./opening-day.resource";

const percent = (value: string) => ({ value, unit: "percentage-points" });
const notice = {
  auctionId: "101",
  organizationLabel: "가온중학교",
  title: "합성 공고",
  itemLabel: null,
  sidoCodeValueId: "11",
  sigunguCodeValueId: null,
  scheduledOpeningAt: "2026-09-10T00:00:00Z",
  baseAmount: { amount: "10000000.00", currency: "KRW" },
  floorRate: percent("90.000"),
};
const published = { floorBaseRate: percent("89.5500"), bidderCount: 2, unobservedAmountCount: 0, belowFloorCount: 1 };
const award = { name: "업체 가", baseRate: percent("89.6000") };

describe("개찰 하루 계약", () => {
  test("점의 글은 하한에서 가까운 순서의 서로 다른 거리만 받는다 — 뒤 값이 0이면 같은 점이 둘이라는 뜻이라 거절한다", () => {
    for (const text of ["", "0", "0,3,12,85", "120,40"]) expect(floorGapPointsSchema.safeParse(text).success, text).toBe(true);
    for (const text of ["-1", "0,0", "1,,2", ",1", "1,", "1.5", "1 ,2", "1,-2", "1,02", "NaN"]) {
      expect(floorGapPointsSchema.safeParse(text).success, text).toBe(false);
    }
  });

  test("개찰 전, 명단 나오기 전, 유찰 공고는 공고 사실만 싣고 결과 칸을 하나라도 실으면 거절한다", () => {
    for (const state of ["scheduled", "roster-pending", "failed"]) {
      expect(openingDayAuctionSchema.safeParse({ state, ...notice }).success).toBe(true);
      for (const [key, value] of Object.entries({ ...published, award })) {
        expect(openingDayAuctionSchema.safeParse({ state, ...notice, [key]: value }).success, `${state}.${key}`).toBe(false);
      }
    }
  });

  test("낙찰과 결과 모름은 하한과 업체 수를 싣고, 낙찰 칸은 낙찰에만 있다", () => {
    expect(openingDayAuctionSchema.safeParse({ state: "awarded", ...notice, ...published, award }).success).toBe(true);
    expect(openingDayAuctionSchema.safeParse({ state: "awarded", ...notice, ...published, award: { name: null, baseRate: null } }).success).toBe(true);
    expect(openingDayAuctionSchema.safeParse({ state: "awarded", ...notice, ...published }).success).toBe(false);
    expect(openingDayAuctionSchema.safeParse({ state: "unknown", ...notice, ...published }).success).toBe(true);
    expect(openingDayAuctionSchema.safeParse({ state: "unknown", ...notice, ...published, award }).success).toBe(false);
    expect(openingDayAuctionSchema.safeParse({ state: "unknown", ...notice }).success).toBe(false);
  });

  test("공고 줄에 업체 id를 싣는 칸이 없다 — 이름을 내린 업체를 id로 다시 찾지 못하게 한다", () => {
    const withId = { state: "awarded", ...notice, ...published, award: { ...award, supplierPartyId: "7" } };
    expect(openingDayAuctionSchema.safeParse(withId).success).toBe(false);
  });

  test("시도별 건수는 상태 다섯을 모두 싣고 지역을 모르는 공고는 시도 id가 null이다", () => {
    const counts = { scheduled: 0, rosterPending: 1, failed: 2, awarded: 3, unknown: 0 };
    expect(openingDaySidoCountsSchema.safeParse({ sidoCodeValueId: null, counts }).success).toBe(true);
    const { unknown: _unknown, ...missing } = counts;
    expect(openingDaySidoCountsSchema.safeParse({ sidoCodeValueId: "11", counts: missing }).success).toBe(false);
  });

  test("경로는 날짜를 path로, 시도는 query로 받고 이름 대신 코드값 id만 받는다", () => {
    const operation = openingDayV1Operations.getOpeningDay;
    expect(operation.buildPath({ path: { day: "2026-09-10" }, query: {} })).toBe("/api/v1/opening-days/2026-09-10");
    expect(operation.buildPath({ path: { day: "2026-09-10" }, query: { sido: "11" } })).toBe("/api/v1/opening-days/2026-09-10?sido=11");
    expect(operation.pathSchema.safeParse({ day: "20260910" }).success).toBe(false);
    expect(operation.querySchema.safeParse({ sido: "경남" }).success).toBe(false);
  });
});

describe("개찰일 목록 계약", () => {
  test("날마다 전국 수와 시도별 수를 싣고 기간을 고르는 입력이 없다", () => {
    const lineage = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
    const response = {
      from: "2025-09-10",
      to: "2026-09-10",
      days: [{ day: "2026-09-10", total: 3, awardedCount: 1, bySido: [{ sidoCodeValueId: "11", count: 2 }, { sidoCodeValueId: null, count: 1 }] }],
      regions: [{ codeValueId: "11", scheme: "eat:auction-location-sido", code: "01", label: "가온도" }],
      meta: { asOf: "2026-09-10T05:00:00Z", lineage, calculationVersion: "opening-day-1" },
    };
    const parsed = openingDaysV1ResponseSchema.safeParse(response);
    expect(parsed.error?.issues ?? []).toEqual([]);
    expect(openingDayV1Operations.listOpeningDays.buildPath({})).toBe("/api/v1/opening-days");
  });
});
