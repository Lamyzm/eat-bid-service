import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS, analysisV1Operations } from "@eatbid/contracts";
import { canonicalDecimal, krw } from "@eatbid/domain";

import type { AnalysisConditionOptionsReading } from "../../application/analysis-condition-options-reader";
import type { AnalysisConditionOptionsResult } from "../../application/find-analysis-condition-options";
import { toAnalysisConditionOptionsResponse } from "./analysis-condition-options.presenter";

const schema = analysisV1Operations.findConditionOptions.successResponses[200].schema;

const reading: AnalysisConditionOptionsReading = {
  selectedRegion: null,
  sido: [],
  sigungu: [],
  regionUnobservedCount: 0,
  items: AUCTION_ITEM_ATOMS.map((atom) => ({ atom, count: 0 })),
  itemUnknownCount: 0,
  organizations: [],
  organizationsTruncated: false,
  axisCounts: null,
  lineage: null,
};

const resultOf = (axisCounts: AnalysisConditionOptionsReading["axisCounts"]) =>
  ({ input: {} as AnalysisConditionOptionsResult["input"], reading: { ...reading, axisCounts } }) satisfies AnalysisConditionOptionsResult;

describe("조건 사전 응답의 축별 건수(#1245)", () => {
  test("묻지 않으면 축별 건수 key가 없다", () => {
    const response = toAnalysisConditionOptionsResponse(resultOf(null));
    expect(response).not.toHaveProperty("axisCounts");
    expect(schema.safeParse(response).success).toBe(true);
  });

  test("하한율은 소수 셋째 %, 명단 구간은 경계와 함께, 기초금액 범위는 금액으로 싣는다", () => {
    const response = toAnalysisConditionOptionsResponse(resultOf({
      floorRates: [{ floorRateMilli: 90_000n, count: 5 }, { floorRateMilli: 88_000n, count: 1 }],
      listCount: { all: 5, bands: [{ min: 0, max: 29, count: 3 }, { min: 60, max: null, count: 0 }] },
      baseAmount: { all: 5, near: { range: { min: krw(canonicalDecimal("500000.00", 2)), max: krw(canonicalDecimal("2000000.00", 2)) }, count: 4 } },
    }));
    expect(response.axisCounts).toEqual({
      floorRates: [
        { floorRate: { value: "90.000", unit: "percentage-points" }, count: 5 },
        { floorRate: { value: "88.000", unit: "percentage-points" }, count: 1 },
      ],
      listCount: { all: 5, bands: [{ min: 0, max: 29, count: 3 }, { min: 60, max: null, count: 0 }] },
      baseAmount: { all: 5, near: { min: { amount: "500000.00", currency: "KRW" }, max: { amount: "2000000.00", currency: "KRW" }, count: 4 } },
    });
    expect(schema.safeParse(response).success).toBe(true);
  });
});
