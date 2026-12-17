import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../../registry";
import { myAreasV1Operations } from "../../me/areas/operations";
import { myAreaRecordV1ResponseSchema, myAreasOverviewV1ResponseSchema } from "../../me/areas/areas.response";
import { areaDistributionV1ResponseSchema, areaSummaryV1ResponseSchema } from "./area-detail.response";
import { areaMarketV1Operations, nationalAreasQuerySchema } from "./area-market.operations";
import { AREA_BASE_AMOUNT_BANDS, areaAboveFloorFigureSchema, areaConditionsQuerySchema } from "./area-market.resource";
import { nationalAreasV1ResponseSchema } from "./area-national.response";

const pp = (value: string) => ({ value, unit: "percentage-points" });
const money = (amount: string) => ({ amount, currency: "KRW" });
const area = (codeValueId: string, code: string, label: string | null) => ({ codeValueId, code, scheme: "eat:eligibility-area", label });
const reference = { area: area("7651", "15653", "경남/김해시"), sido: area("7650", "15000", "경남/전체"), wholeSido: false };
const meta = {
  lineage: {
    buildId: "40",
    sourceReleaseId: null,
    calcVersion: "mart-r13",
    computedAt: "2026-12-14T00:00:00Z",
    coverage: null,
    regionScheme: "eat:eligibility-area",
  },
  period: { period: "12m", fromKst: "2025-12-15", throughKst: "2026-12-14" },
  calculationVersion: "area-market-1",
  sampleCount: 61,
};
const facets = {
  periods: [{ period: "12m", count: 61 }, { period: "6m", count: 30 }],
  awardMethods: [{ awardMethod: "31", label: "최저가", applied: false, ifToggled: 40 }],
  floorRates: [{ floorRate: pp("90.000"), applied: true, ifToggled: 70 }],
  items: [{ item: "51", label: null, applied: false, ifToggled: 12 }],
  baseAmountBands: AREA_BASE_AMOUNT_BANDS.map((band, index) => ({
    band,
    min: money(["0.00", "5000000.00", "10000000.00", "30000000.00", "50000000.00"][index]!),
    max: index === 4 ? null : money(["5000000.00", "10000000.00", "30000000.00", "50000000.00"][index]!),
    applied: false,
    ifToggled: 3,
  })),
};

describe("심화 분석 지역 계약(#926)", () => {
  test("다섯 공개 operation과 두 개인 operation이 공개 registry에 같은 경로로 실린다", () => {
    const ids = new Set(publicHttpOperationRegistry.map((operation) => operation.operationId));
    for (const operation of [...Object.values(areaMarketV1Operations), ...Object.values(myAreasV1Operations)]) {
      expect(ids.has(operation.operationId)).toBe(true);
    }
    expect(areaMarketV1Operations.getNationalAreas.path).toBe("/api/v1/analysis/areas");
    expect(areaMarketV1Operations.getAreaSummary.path).toBe("/api/v1/analysis/areas/{eligibilityAreaId}/summary");
    expect(myAreasV1Operations.getMyAreasOverview.path).toBe("/api/v1/me/areas/overview");
    expect(myAreasV1Operations.getMyAreaRecord.path).toBe("/api/v1/me/areas/{eligibilityAreaId}/record");
  });

  test("조건 query는 기간 기본값이 12달이고 축마다 값 하나만 받으며 전국 query는 품목·기초금액을 받지 않는다", () => {
    expect(areaConditionsQuerySchema.parse({})).toEqual({ period: "12m" });
    expect(areaConditionsQuerySchema.parse({ awardMethod: "31", floorRate: "90.000", item: "51", baseAmountBand: "10m-30m" }))
      .toEqual({ period: "12m", awardMethod: "31", floorRate: "90.000", item: "51", baseAmountBand: "10m-30m" });
    expect(areaConditionsQuerySchema.safeParse({ floorRate: "90" }).success).toBe(false);
    expect(areaConditionsQuerySchema.safeParse({ awardMethod: "최저가" }).success).toBe(false);
    expect(nationalAreasQuerySchema.safeParse({ item: "51" }).success).toBe(false);
  });

  test("50건 판정 숫자는 value와 too-few 두 갈래이고 too-few에는 값이 없다", () => {
    expect(areaAboveFloorFigureSchema.parse({ kind: "too-few", count: 12 })).toEqual({ kind: "too-few", count: 12 });
    expect(areaAboveFloorFigureSchema.safeParse({ kind: "too-few", count: 12, value: pp("0.1000") }).success).toBe(false);
    expect(areaAboveFloorFigureSchema.safeParse({ kind: "value", value: pp("-0.0500"), count: 61 }).success).toBe(true);
  });

  test("요약·분포 응답은 지역 참조·조건 칸·재현 meta를 함께 싣는다", () => {
    expect(areaSummaryV1ResponseSchema.safeParse({
      area: reference,
      summary: {
        auctionCount: 61,
        organizationCount: 20,
        aboveFloorPp: { kind: "value", value: pp("0.0764"), count: 55 },
        participants: { kind: "value", value: "7.5", count: 55 },
        belowFloor: { kind: "value", value: { value: "0.031250", unit: "ratio" }, belowFloorBidCount: 15, bidCount: 480, count: 58 },
        jointAreaCount: 5,
        withWholeSidoCount: 2,
      },
      facets,
      meta,
    }).success).toBe(true);
    expect(areaDistributionV1ResponseSchema.safeParse({
      area: reference,
      tooFew: false,
      bins: [{ fromPp: null, toPp: pp("0.0000"), count: 1 }, { fromPp: pp("5.0000"), toPp: null, count: 2 }],
      months: [{ month: "2026-12", auctionCount: 3, aboveFloorPp: { kind: "too-few", count: 3 } }],
      meta,
    }).success).toBe(true);
  });

  test("전국 응답은 시도마다 도형 키와 사분위를 싣고 도형 매핑이 없는 시도도 남는다", () => {
    const row = { area: area("7651", "15653", "경남/김해시"), auctionCount: 61, aboveFloorPp: { kind: "too-few", count: 3 }, participants: { kind: "too-few", count: 3 } };
    expect(nationalAreasV1ResponseSchema.safeParse({
      sidos: [
        { sido: area("7650", "15000", "경남/전체"), shapeKeys: ["south-gyeongsang"], auctionCount: 70, quartile: 4, participants: { kind: "value", value: "6", count: 60 }, whole: null, areas: [row] },
        { sido: area("7660", "18000", "전남광주/전체"), shapeKeys: [], auctionCount: 0, quartile: null, participants: { kind: "too-few", count: 0 }, whole: null, areas: [] },
      ],
      ungrouped: [],
      meta,
    }).success).toBe(true);
    expect(nationalAreasV1ResponseSchema.safeParse({ sidos: [], ungrouped: [], meta: { ...meta, period: null, lineage: { ...meta.lineage, buildId: null } } }).success).toBe(true);
  });

  test("내 지역 목록 meta는 표본 수를 싣지 않고 내 성적은 넣은 자리를 하한선 축으로 싣는다", () => {
    const { sampleCount: _unused, ...overviewMeta } = meta;
    expect(myAreasOverviewV1ResponseSchema.safeParse({
      businesses: [{ businessId: "101", areaSource: "unset" }],
      areas: [{ reference, auctionCount: 61, aboveFloorPp: { kind: "value", value: pp("0.0764"), count: 55 }, openCount: 2, businessIds: ["102"] }],
      meta: overviewMeta,
    }).success).toBe(true);
    expect(myAreaRecordV1ResponseSchema.safeParse({
      area: reference,
      rows: [{ businessId: "102", enteredCount: 2, wonCount: 1, bids: [
        { auctionId: "9001", openedAt: "2026-12-01T02:00:00Z", aboveFloorPp: pp("0.1200"), won: true },
        { auctionId: "9002", openedAt: "2026-11-01T02:00:00Z", aboveFloorPp: null, won: false },
      ] }],
      meta,
    }).success).toBe(true);
  });
});
