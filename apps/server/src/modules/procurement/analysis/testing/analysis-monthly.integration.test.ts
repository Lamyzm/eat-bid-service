// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501과 분석 코호트 표본을 쓴다.
// 여기서만 확인되는 것은 달 자르기와 분위 SQL이다 — 날짜 기준 열을 KST로 자른 달 경계, `percentile_disc`가 관측값 하나를 고르는지,
// 평균을 축의 자릿수로 반올림하는지는 실제 질의를 돌려야 닫힌다.
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import type { AnalysisCohortQuery } from "../../application/analysis-time-series-reader";
import { kstDayAfter, kstDayStart, kstDate } from "../../domain/kst-day";
import { organizationId } from "../../domain/organization-id";
import type { AnalysisMonthStatsReading } from "../application/analysis-monthly-reader";
import { DrizzleAnalysisMonthlyReader } from "../infrastructure/drizzle/drizzle-analysis-monthly-reader";
import { analysisBaseRateSeed, analysisExtraSeed } from "../../../../../fixtures/analysis-cohort.fixture";
import { withSeededDatabase } from "../../../../../fixtures/organization-attempts.fixture";

const query = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  from: kstDayStart(kstDate("2026-08-01")),
  before: kstDayAfter(kstDate("2026-09-30")),
  dateBasis: "opened",
  floorRateMilli: 90_000n,
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  overlayOrganizationIds: [],
  comparisonScope: { kind: "national" },
  rateBasis: "assessment",
  baseAmountRange: null,
} as const satisfies AnalysisCohortQuery;

/** 축이 붙은 값을 `축:값` 글로 편다. 값은 도메인 brand라 문자열 기대값과 바로 견주지 못한다. */
const axisText = (value: { readonly basis: string; readonly rate: string } | null | undefined): string | null =>
  value === null || value === undefined ? null : `${value.basis}:${value.rate}`;

const quantiles = (row: AnalysisMonthStatsReading | undefined): (string | null)[] =>
  [row?.p10, row?.p25, row?.p50, row?.p75, row?.p90].map(axisText);

test("달마다 값은 날짜 기준 열을 KST 달로 자르고 분위는 관측값, 평균은 축의 자릿수로 낸다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisMonthlyReader(drizzle({ client }));
    const assessment = await reader.readMonthly(query);
    expect(assessment.lineage?.buildId).toBe(501n);
    // 205는 UTC 8월 31일 15시, KST 9월 1일 0시다. UTC로 자르면 8월로 밀린다.
    expect(assessment.comparison.map((row): [string, number] => [row.month, row.count])).toEqual([["2026-08", 5], ["2026-09", 1]]);
    const august = assessment.comparison[0];
    // 90.000·90.050·90.100·90.120·90.199의 평균 90.0938을 소수 셋째로 반올림한다.
    expect(axisText(august?.mean)).toBe("assessment:90.094");
    expect(quantiles(august)).toEqual(["90.000", "90.050", "90.100", "90.120", "90.199"].map((rate) => `assessment:${rate}`));
    expect(assessment.target.map((row): [string, number] => [row.month, row.count])).toEqual([["2026-08", 3]]);

    const base = await reader.readMonthly({ ...query, rateBasis: "base" });
    // 기초금액 대비 값이 없는 205는 이 축에서 빠지므로 9월 줄이 없다(빈 달은 use case가 채운다).
    expect(base.comparison.map((row): [string, number] => [row.month, row.count])).toEqual([["2026-08", 5]]);
    expect(axisText(base.comparison[0]?.mean)).toBe("base:89.1949");
    expect(axisText(base.comparison[0]?.p50)).toBe("base:89.1990");
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
    await client.unsafe(analysisBaseRateSeed);
  });
}, 180_000);
