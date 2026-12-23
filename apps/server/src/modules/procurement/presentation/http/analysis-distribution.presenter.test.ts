import { describe, expect, test } from "bun:test";
import { analysisV1Operations } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw } from "@eatbid/domain";
import { kstDate } from "../../domain/kst-day";
import { organizationId } from "../../domain/organization-id";
import type { AnalysisDistributionResult, FindAnalysisDistributionInput } from "../../application/find-analysis-distribution";
import { toAnalysisDistributionResponse } from "./analysis-distribution.presenter";

const schema = analysisV1Operations.findDistribution.successResponses[200].schema;

const input: FindAnalysisDistributionInput = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  period: { from: kstDate("2026-08-01"), to: kstDate("2026-09-30") },
  dateBasis: "opened",
  comparisonScope: { kind: "national" },
  floorRate: bidRate(canonicalDecimal("88.000", 3)),
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  rateBasis: "assessment",
  baseAmountRange: null,
  summary: null,
};

function resultOf(request: FindAnalysisDistributionInput): AnalysisDistributionResult {
  return {
    input: request,
    lineage: null,
    bins: [{ fromMilli: 86_400n, toMilli: 86_500n, targetCount: 1, comparisonCount: 2 }],
    targetOutside: { below: 0, above: 0 },
    comparisonOutside: { below: 0, above: 0 },
    targetTotal: 1,
    comparisonTotal: 2,
    targetSummary: request.summary === null ? null : { median: { basis: "base", rate: baseRelativeBidRate(canonicalDecimal("88.1234", 4)) }, belowCount: 1 },
    comparisonSummary: request.summary === null ? null : { median: null, belowCount: null },
  };
}

describe("분석 분포 응답 presenter", () => {
  test("값 축과 기초금액을 보내지 않은 요청에는 옛 응답에 없던 key를 싣지 않는다", () => {
    const response = toAnalysisDistributionResponse(resultOf(input), { echoRateBasis: false });
    expect(Object.keys(response).sort()).toEqual(["bins", "comparisonOutside", "meta", "targetOutside"]);
    expect(Object.keys(response.meta).sort()).toEqual(["build", "comparisonTotal", "targetTotal"]);
    expect(response.bins[0]?.from.value).toBe("86.400");
    expect(schema.safeParse(response).success).toBe(true);
  });

  test("사정률 축을 직접 보낸 요청에는 그 축을 되돌린다", () => {
    expect(toAnalysisDistributionResponse(resultOf(input), { echoRateBasis: true })).toMatchObject({ rateBasis: "assessment" });
  });

  test("기초금액 대비 축은 경계를 소수 넷째로 내고 요약과 적용한 기초금액 범위를 싣는다", () => {
    const request: FindAnalysisDistributionInput = {
      ...input,
      rateBasis: "base",
      baseAmountRange: { min: krw(canonicalDecimal("500.00", 2)), max: krw(canonicalDecimal("2000.00", 2)) },
      summary: { below: null },
    };
    const response = toAnalysisDistributionResponse(resultOf(request), { echoRateBasis: true });
    expect(response).toMatchObject({
      rateBasis: "base",
      bins: [{ from: { value: "86.4000" }, to: { value: "86.5000" } }],
      targetSummary: { median: { value: "88.1234", unit: "percentage-points" }, belowCount: 1 },
      comparisonSummary: { median: null, belowCount: null },
      meta: { baseAmountRange: { min: { amount: "500.00", currency: "KRW" }, max: { amount: "2000.00", currency: "KRW" } } },
    });
    expect(schema.safeParse(response).success).toBe(true);
  });
});
