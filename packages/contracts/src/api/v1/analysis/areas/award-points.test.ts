import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../../registry";
import { areaAwardPointsV1Operations, awardPointsQuerySchema } from "./award-points.operations";
import { awardPointsV1ResponseSchema } from "./award-points.response";

const money = (amount: string) => ({ amount, currency: "KRW" });

const response = {
  points: [{
    auctionId: "7",
    organizationId: "3",
    openedAt: "2026-11-18T02:00:00Z",
    aboveFloorPp: { value: "-0.0120", unit: "percentage-points" },
    baseAmount: money("12000000.00"),
    floorRate: { value: "90.000", unit: "percentage-points" },
  }],
  facets: {
    periods: [{ period: "12m", count: 1 }, { period: "6m", count: 1 }],
    floorRate: { value: { value: "90.000", unit: "percentage-points" }, applied: true, ifToggled: 4 },
    baseAmount: { min: money("6000000.00"), max: money("24000000.00"), applied: false, ifToggled: 1 },
  },
  meta: {
    lineage: {
      buildId: "40",
      sourceReleaseId: null,
      calcVersion: "eligibility-round-1",
      computedAt: "2026-12-14T00:00:00Z",
      coverage: null,
      regionScheme: "eat:eligibility-area",
    },
    period: { period: "12m", fromKst: "2025-12-15", throughKst: "2026-12-14" },
    sampleCount: 1,
  },
};

describe("이 지역 낙찰 점 query(#931)", () => {
  test("기간 기본은 12달이고, 조건은 기준 값을 보내며 끈 조건만 off로 적는다", () => {
    expect(awardPointsQuerySchema.parse({})).toEqual({ period: "12m" });
    expect(awardPointsQuerySchema.parse({ period: "6m", floorRate: "90.000", baseAmountNear: "12000000.00", off: "base-amount" }))
      .toEqual({ period: "6m", floorRate: "90.000", baseAmountNear: "12000000.00", off: ["base-amount"] });
    expect(awardPointsQuerySchema.safeParse({ period: "3m" }).success).toBe(false);
    expect(awardPointsQuerySchema.safeParse({ off: ["item"] }).success).toBe(false);
  });
});

describe("이 지역 낙찰 점 응답(#931)", () => {
  test("점은 하한선 위 %p를 부호와 함께 싣고 조건 칸은 바꾸면 남는 건수(ifToggled)를 싣는다", () => {
    expect(awardPointsV1ResponseSchema.parse(response)).toEqual(response);
    const { ifToggled: _dropped, ...withoutCount } = response.facets.floorRate;
    expect(awardPointsV1ResponseSchema.safeParse({ ...response, facets: { ...response.facets, floorRate: withoutCount } }).success).toBe(false);
  });

  test("점에는 고객 배정·eatbid 값 칸이 없다 — 다른 계정이 eatbid 고객인지 드러내지 않는다", () => {
    const [point] = response.points;
    expect(awardPointsV1ResponseSchema.safeParse({ ...response, points: [{ ...point, customer: true }] }).success).toBe(false);
  });

  test("operation은 공개 registry에 있고 지역은 숫자 id path다", () => {
    expect(publicHttpOperationRegistry.map((operation) => operation.operationId)).toContain("listAreaAwardPoints");
    expect(areaAwardPointsV1Operations.listAreaAwardPoints.buildPath({ path: { eligibilityAreaId: "15653" }, query: { period: "6m" } }))
      .toBe("/api/v1/analysis/areas/15653/award-points?period=6m");
  });
});
