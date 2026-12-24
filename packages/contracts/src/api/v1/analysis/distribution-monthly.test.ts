import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { analysisV1Operations } from "./operations";

const 기본질의 = {
  organizationId: "1",
  from: "2026-01-01",
  to: "2026-03-31",
  dateBasis: "opened",
  comparisonScope: "national",
  floorRate: "88.000",
  awardMethodCodeValueId: "31",
} as const;

const lineage = {
  buildId: null,
  sourceReleaseId: null,
  calcVersion: null,
  computedAt: null,
  coverage: null,
  regionScheme: null,
} as const;

function 실패한자리(schema: { safeParse(value: unknown): { success: boolean; error?: { issues: { path: PropertyKey[] }[] } } }, query: unknown): readonly string[] {
  const result = schema.safeParse(query);
  return result.success ? [] : (result.error?.issues ?? []).map((issue) => String(issue.path[0]));
}

const rate = (value: string) => ({ value, unit: "percentage-points" as const });

describe("분석 분포·달마다 값의 조건 계약", () => {
  const distribution = analysisV1Operations.findDistribution.querySchema;
  const monthly = analysisV1Operations.findMonthly.querySchema;

  test("기초금액 기준 값은 원 단위 소수 둘째 문자열로 모든 분석 조회가 받는다", () => {
    for (const operation of Object.values(analysisV1Operations)) {
      const extra = operation.operationId === "findAnalysisHistory" ? { population: "target" } : {};
      expect(operation.querySchema.safeParse({ ...기본질의, ...extra, baseAmountNear: "25000000.00" }).success).toBe(true);
      expect(operation.querySchema.safeParse({ ...기본질의, ...extra, baseAmountNear: "25000000" }).success).toBe(false);
    }
  });

  test("값 축은 건수·분포·달마다 값만 받고, 값 이름이 사정률로 박힌 시간축·이력은 400으로 거절한다", () => {
    expect(distribution.safeParse({ ...기본질의, rateBasis: "base" }).success).toBe(true);
    expect(monthly.safeParse({ ...기본질의, rateBasis: "base" }).success).toBe(true);
    for (const options of [analysisV1Operations.findRegionOptions, analysisV1Operations.findItemOptions, analysisV1Operations.findOrganizationOptions]) {
      expect(options.querySchema.safeParse({ ...기본질의, rateBasis: "base" }).success).toBe(true);
    }
    expect(analysisV1Operations.findTimeSeries.querySchema.safeParse({ ...기본질의, rateBasis: "base" }).success).toBe(false);
    expect(analysisV1Operations.findHistory.querySchema.safeParse({ ...기본질의, population: "target", rateBasis: "base" }).success)
      .toBe(false);
  });

  test("비교 기준 값은 요약을 켤 때만 받고 자릿수가 값 축과 같아야 한다", () => {
    expect(실패한자리(distribution, { ...기본질의, below: "88.100" })).toContain("below");
    expect(distribution.safeParse({ ...기본질의, include: "summary", below: "88.100" }).success).toBe(true);
    expect(distribution.safeParse({ ...기본질의, include: "summary", rateBasis: "base", below: "88.1000" }).success).toBe(true);
    // 기초금액 대비 축에 사정률 자릿수를, 사정률 축에 넷째 자리를 보내면 다른 축의 값으로 비교하는 것이다.
    expect(실패한자리(distribution, { ...기본질의, include: "summary", rateBasis: "base", below: "88.100" })).toContain("below");
    expect(실패한자리(distribution, { ...기본질의, include: "summary", below: "88.1000" })).toContain("below");
    expect(distribution.safeParse({ ...기본질의, include: "summary" }).success).toBe(true);
    // 읽어 낸 품목만 켠 요청은 요약을 켠 것이 아니다.
    expect(실패한자리(distribution, { ...기본질의, include: "item-reading", below: "88.100" })).toContain("below");
  });

  test("읽어 낸 품목은 모든 분석 조회가 include=item-reading으로 받고, 분포는 요약과 함께 받는다(ADR 0138)", () => {
    for (const operation of Object.values(analysisV1Operations)) {
      const extra = operation.operationId === "findAnalysisHistory" ? { population: "target" } : {};
      expect(operation.querySchema.parse({ ...기본질의, ...extra, include: "item-reading" })).toMatchObject({ include: ["item-reading"] });
      expect(operation.querySchema.safeParse({ ...기본질의, ...extra, include: "roster" }).success).toBe(false);
    }
    expect(distribution.parse({ ...기본질의, include: ["summary", "item-reading"], below: "88.100" }))
      .toMatchObject({ include: ["summary", "item-reading"] });
    expect(monthly.safeParse({ ...기본질의, include: "summary" }).success).toBe(false);
  });

  test("공개 registry가 달마다 값을 한 번만 갖고 분석 resource 아래에 둔다", () => {
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "findAnalysisMonthly");
    expect(found).toHaveLength(1);
    expect(found[0]!.route.resource).toBe("analysis");
  });
});

describe("분석 분포·달마다 값의 응답 계약", () => {
  const distribution = analysisV1Operations.findDistribution.successResponses[200].schema;
  const monthly = analysisV1Operations.findMonthly.successResponses[200].schema;
  const outside = { below: 0, above: 0 };
  const meta = { targetTotal: 1, comparisonTotal: 2, build: lineage };

  test("값 축을 보내지 않은 옛 요청의 분포 응답은 옛 모양 그대로 통과한다", () => {
    expect(distribution.safeParse({
      bins: [{ from: rate("88.000"), to: rate("88.100"), targetCount: 1, comparisonCount: 2 }],
      targetOutside: outside,
      comparisonOutside: outside,
      meta,
    }).success).toBe(true);
  });

  test("기초금액 대비 분포는 경계와 가운데 값이 소수 넷째 atom이고 사정률 자릿수를 받지 않는다", () => {
    const base = {
      rateBasis: "base",
      bins: [{ from: rate("86.4000"), to: rate("86.5000"), targetCount: 1, comparisonCount: 2 }],
      targetOutside: outside,
      comparisonOutside: outside,
      targetSummary: { median: rate("88.1234"), belowCount: 1 },
      comparisonSummary: { median: null, belowCount: null },
      meta: { ...meta, baseAmountRange: { min: { amount: "500.00", currency: "KRW" }, max: { amount: "2000.00", currency: "KRW" } } },
    };
    expect(distribution.safeParse(base).success).toBe(true);
    expect(distribution.safeParse({ ...base, targetSummary: { median: rate("88.123"), belowCount: 1 } }).success).toBe(false);
  });

  test("달마다 값은 축으로 갈리고 낙찰 없는 달은 건수 0과 null 값으로 온다", () => {
    const empty = { count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null };
    const filled = { count: 3, mean: rate("88.1234"), p10: rate("87.9000"), p25: rate("88.0000"), p50: rate("88.1000"), p75: rate("88.3000"), p90: rate("88.5000") };
    const month = { month: "2026-01", from: "2026-01-15", through: "2026-01-31", target: empty, comparison: filled };
    expect(monthly.safeParse({ rateBasis: "base", months: [month], meta }).success).toBe(true);
    // 사정률 갈래는 소수 셋째 atom이라 넷째 자리 값을 받지 않는다.
    expect(monthly.safeParse({ rateBasis: "assessment", months: [month], meta }).success).toBe(false);
  });
});
