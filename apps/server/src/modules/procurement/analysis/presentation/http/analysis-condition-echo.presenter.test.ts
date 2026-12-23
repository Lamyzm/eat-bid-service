import { describe, expect, test } from "bun:test";
import { analysisV1Operations } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw } from "@eatbid/domain";
import type { AnalysisMonthlyResult } from "../../application/find-analysis-monthly";
import type { FindAnalysisTimeSeriesInput } from "../../../application/find-analysis-time-series";
import { kstDate } from "../../../domain/kst-day";
import { kstMonth } from "../../../domain/kst-month";
import { organizationId } from "../../../domain/organization-id";
import { toAnalysisTimeSeriesResponse } from "../../../presentation/http/analysis.presenter";
import { toAnalysisMonthlyResponse } from "./analysis-monthly.presenter";

const condition = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  period: { from: kstDate("2026-08-15"), to: kstDate("2026-09-30") },
  dateBasis: "opened",
  comparisonScope: { kind: "national" },
  floorRate: bidRate(canonicalDecimal("88.000", 3)),
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  baseAmountRange: null,
} as const;

const range = { min: krw(canonicalDecimal("500.00", 2)), max: krw(canonicalDecimal("2000.00", 2)) };
const wireRange = { min: { amount: "500.00", currency: "KRW" }, max: { amount: "2000.00", currency: "KRW" } } as const;

describe("분석 응답의 조건 되돌림", () => {
  test("시간축은 기준 기초금액을 보낸 요청에만 적용한 범위를 effectiveFilter에 되돌린다", () => {
    const timeSeries = (input: FindAnalysisTimeSeriesInput) =>
      toAnalysisTimeSeriesResponse({ state: "unavailable", input, reason: "snapshot-unavailable" }).meta.effectiveFilter;
    expect(timeSeries({ ...condition, overlayOrganizationIds: [] })).not.toHaveProperty("baseAmountRange");
    expect(timeSeries({ ...condition, baseAmountRange: range, overlayOrganizationIds: [] }).baseAmountRange).toEqual(wireRange);
  });

  test("시간축은 읽어 낸 품목으로도 거른 요청에만 그 사실을 되돌리고, 거름 값 안에는 새 key를 섞지 않는다(ADR 0138)", () => {
    const timeSeries = (itemFilter: FindAnalysisTimeSeriesInput["itemFilter"]) => {
      const response = toAnalysisTimeSeriesResponse({
        state: "unavailable",
        input: { ...condition, itemFilter, overlayOrganizationIds: [] },
        reason: "snapshot-unavailable",
      });
      expect(analysisV1Operations.findTimeSeries.successResponses[200].schema.safeParse(response).success).toBe(true);
      return response.meta.effectiveFilter;
    };
    expect(timeSeries({ kind: "unknown" })).not.toHaveProperty("itemReading");
    for (const kind of ["all", "unknown"] as const) {
      expect(timeSeries({ kind, withReadings: true })).toMatchObject({ itemFilter: { kind }, itemReading: "include" });
    }
    expect(timeSeries({ kind: "atoms", atoms: ["육류"], unknown: false, withReadings: true }))
      .toMatchObject({ itemFilter: { kind: "atoms", atoms: ["육류"], unknown: false }, itemReading: "include" });
  });

  test("달마다 값은 축의 atom으로 값을 내고 기초금액 범위는 보낸 요청에만 meta에 싣는다", () => {
    const value = { basis: "base" as const, rate: baseRelativeBidRate(canonicalDecimal("88.1000", 4)) };
    const result: AnalysisMonthlyResult = {
      input: { ...condition, rateBasis: "base", baseAmountRange: range },
      lineage: null,
      months: [{
        month: kstMonth("2026-08"),
        from: kstDate("2026-08-15"),
        through: kstDate("2026-08-31"),
        target: { count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null },
        comparison: { count: 1, mean: value, p10: value, p25: value, p50: value, p75: value, p90: value },
      }],
      targetTotal: 0,
      comparisonTotal: 1,
    };
    const response = toAnalysisMonthlyResponse(result);
    expect(response).toMatchObject({
      rateBasis: "base",
      months: [{ month: "2026-08", from: "2026-08-15", comparison: { count: 1, p50: { value: "88.1000" } } }],
      meta: { baseAmountRange: wireRange },
    });
    expect(analysisV1Operations.findMonthly.successResponses[200].schema.safeParse(response).success).toBe(true);
    const plain = toAnalysisMonthlyResponse({ ...result, input: { ...result.input, baseAmountRange: null } });
    expect(plain.meta).not.toHaveProperty("baseAmountRange");
  });
});
