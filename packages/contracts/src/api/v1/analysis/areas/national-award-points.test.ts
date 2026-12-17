import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../../registry";
import { nationalAwardPointsQuerySchema } from "./national-award-points.operations";
import { maxNationalAwardPoints, nationalAwardPointsV1ResponseSchema } from "./national-award-points.response";

const pp = (value: string) => ({ value, unit: "percentage-points" });

const response = {
  points: [{ openedAt: "2026-11-18T02:00:00Z", aboveFloorPp: pp("0.3120") }],
  facets: {
    items: [
      { item: { kind: "atom", atom: "육류" }, count: 812 },
      { item: { kind: "unrestricted" }, count: 233 },
    ],
  },
  monthly: [{ item: { kind: "unrestricted" }, month: "2026-11", medianAboveFloorPp: pp("0.2500"), count: 40 }],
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

describe("전국 낙찰 옅은 점 query(#998)", () => {
  test("아무것도 보내지 않으면 전국·모든 품목·12달이고, 값 하나도 배열로 편다", () => {
    expect(nationalAwardPointsQuerySchema.parse({})).toEqual({ period: "12m" });
    expect(nationalAwardPointsQuerySchema.parse({ area: "15653", items: "육류", itemUnrestricted: "include", include: "monthly" }))
      .toEqual({ period: "12m", area: ["15653"], items: ["육류"], itemUnrestricted: "include", include: ["monthly"] });
  });

  test("제한 없음만 고르면서 원자를 함께 보내면 뜻이 둘이라 거절한다", () => {
    expect(nationalAwardPointsQuerySchema.safeParse({ items: ["육류"], itemUnrestricted: "only" }).success).toBe(false);
    expect(nationalAwardPointsQuerySchema.safeParse({ itemUnrestricted: "only" }).success).toBe(true);
  });

  test("지역은 숫자 id만 받고 이름·없는 품목·모르는 include는 거절한다", () => {
    expect(nationalAwardPointsQuerySchema.safeParse({ area: ["김해시"] }).success).toBe(false);
    expect(nationalAwardPointsQuerySchema.safeParse({ items: ["축산"] }).success).toBe(false);
    expect(nationalAwardPointsQuerySchema.safeParse({ include: ["points"] }).success).toBe(false);
  });
});

describe("전국 낙찰 옅은 점 응답(#998)", () => {
  test("점은 개찰 시각과 하한선 위 %p만 싣고 품목 칸은 원자와 제한 없음을 가른다", () => {
    expect(nationalAwardPointsV1ResponseSchema.parse(response)).toEqual(response);
    const [point] = response.points;
    expect(nationalAwardPointsV1ResponseSchema.safeParse({ ...response, points: [{ ...point, auctionId: "7" }] }).success).toBe(false);
    expect(nationalAwardPointsV1ResponseSchema.safeParse({
      ...response,
      facets: { items: [{ item: { kind: "unknown" }, count: 1 }] },
    }).success).toBe(false);
  });

  test("달별 가운데는 opt-in이라 없으면 null이고, 점은 상한을 넘지 않는다", () => {
    expect(nationalAwardPointsV1ResponseSchema.safeParse({ ...response, monthly: null }).success).toBe(true);
    const tooMany = Array.from({ length: maxNationalAwardPoints + 1 }, () => response.points[0]);
    expect(nationalAwardPointsV1ResponseSchema.safeParse({ ...response, points: tooMany }).success).toBe(false);
  });

  test("operation은 공개 registry에 있고 경로는 지역 없는 award-points다", () => {
    const operation = publicHttpOperationRegistry.find((candidate) => candidate.operationId === "listNationalAwardPoints");
    expect(operation?.route.segments).toEqual(["award-points"]);
  });
});
