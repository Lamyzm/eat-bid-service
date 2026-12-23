import { describe, expect, test } from "bun:test";

import { AUCTION_ITEM_ATOMS } from "../../../values/auction-item";
import { analysisV1Operations } from "./operations";

const options = analysisV1Operations.findConditionOptions;
const 기본질의 = {
  organizationId: "1",
  from: "2026-01-01",
  to: "2026-03-31",
  dateBasis: "opened",
  comparisonScope: "national",
  floorRate: "90.000",
  awardMethodCodeValueId: "31",
} as const;

const lineage = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null } as const;
const base = {
  selectedRegion: null,
  sidoCounts: [],
  sigunguCounts: [],
  regionUnobservedCount: 0,
  itemCounts: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: 0 })),
  itemUnknownCount: 0,
  organizations: [],
  organizationsTruncated: false,
  meta: { observationBuild: lineage },
};

describe("조건 사전의 축별 건수 계약(#1245)", () => {
  test("축별 건수는 opt-in이고 기초금액 기준 값은 그 요청에서만 받는다", () => {
    expect(options.querySchema.safeParse({ ...기본질의, include: "axis-counts" }).success).toBe(true);
    expect(options.querySchema.safeParse({ ...기본질의, include: "axis-counts", baseAmountReference: "25000000.00" }).success).toBe(true);
    expect(options.querySchema.safeParse({ ...기본질의, baseAmountReference: "25000000.00" }).success).toBe(false);
    expect(options.querySchema.safeParse({ ...기본질의, include: "axis-counts", baseAmountReference: "25000000" }).success).toBe(false);
  });

  test("응답은 묻지 않으면 옛 모양 그대로이고, 물으면 하한율·명단 구간·기초금액 건수를 싣는다", () => {
    const schema = options.successResponses[200].schema;
    expect(schema.safeParse(base).success).toBe(true);
    const axisCounts = {
      floorRates: [{ floorRate: { value: "90.000", unit: "percentage-points" }, count: 5 }, { floorRate: { value: "88.000", unit: "percentage-points" }, count: 1 }],
      listCount: { all: 5, bands: [{ min: 0, max: 29, count: 3 }, { min: 30, max: 59, count: 1 }, { min: 60, max: null, count: 0 }] },
      baseAmount: { all: 5, near: { min: { amount: "500000.00", currency: "KRW" }, max: { amount: "2000000.00", currency: "KRW" }, count: 4 } },
    };
    expect(schema.safeParse({ ...base, axisCounts }).success).toBe(true);
    expect(schema.safeParse({ ...base, axisCounts: { ...axisCounts, baseAmount: { all: 5, near: null } } }).success).toBe(true);
  });
});
