import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, Temporal } from "@eatbid/domain";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import type { AnalysisCohortQuery, AnalysisTimeSeriesReader } from "../../application/analysis-time-series-reader";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { kstDate } from "../../domain/kst-day";
import { kstMonth } from "../../domain/kst-month";
import { organizationId } from "../../domain/organization-id";
import type { AnalysisMonthlyReader, AnalysisMonthStatsReading } from "./analysis-monthly-reader";
import { FindAnalysisMonthly, type FindAnalysisMonthlyInput } from "./find-analysis-monthly";

const lineage: MartBuildLineage = {
  buildId: 501n,
  sourceReleaseId: "00000000-0000-0000-0000-000000000501",
  calcVersion: "mart-r2",
  computedAt: Temporal.Instant.from("2026-09-20T00:00:00Z"),
  coverage: null,
  regionScheme: null,
};

const input: FindAnalysisMonthlyInput = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  period: { from: kstDate("2026-07-15"), to: kstDate("2026-09-10") },
  dateBasis: "opened",
  comparisonScope: { kind: "national" },
  floorRate: bidRate(canonicalDecimal("88.000", 3)),
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  rateBasis: "base",
  baseAmountRange: null,
};

const axes = { organizationExists: async () => true, regionExists: async () => true } as unknown as AnalysisTimeSeriesReader;

const value = (text: string) => ({ basis: "base" as const, rate: baseRelativeBidRate(canonicalDecimal(text, 4)) });

function month(text: string, count: number): AnalysisMonthStatsReading {
  const v = value("88.1000");
  return { month: kstMonth(text), count, mean: v, p10: v, p25: v, p50: v, p75: v, p90: v };
}

function readerWith(active: MartBuildLineage | null, seen: AnalysisCohortQuery[] = []): AnalysisMonthlyReader {
  return {
    readMonthly: async (query) => {
      seen.push(query);
      return { lineage: active, target: [month("2026-08", 2)], comparison: [month("2026-07", 1), month("2026-08", 4)] };
    },
  };
}

const run = (reader: AnalysisMonthlyReader) => new EffectRunner().run(new FindAnalysisMonthly(reader, axes).execute(input));

describe("분석 달마다 값 use case", () => {
  test("기간의 달을 빠짐없이 펼치고 첫 달·끝 달은 기간의 시작·끝 날로 자른다", async () => {
    const result = await run(readerWith(lineage));
    expect(result.months.map((row): string[] => [row.month, row.from, row.through])).toEqual([
      ["2026-07", "2026-07-15", "2026-07-31"],
      ["2026-08", "2026-08-01", "2026-08-31"],
      ["2026-09", "2026-09-01", "2026-09-10"],
    ]);
  });

  test("낙찰 없는 달은 건수 0과 빈 값으로 채우고 전체는 달마다 건수의 합이다", async () => {
    const result = await run(readerWith(lineage));
    expect(result.months[0]?.target).toEqual({ count: 0, mean: null, p10: null, p25: null, p50: null, p75: null, p90: null });
    expect(result.months[1]?.target.count).toBe(2);
    expect(result.months[2]?.comparison.count).toBe(0);
    expect(result.targetTotal).toBe(2);
    expect(result.comparisonTotal).toBe(5);
  });

  test("조회에는 값 축과 기간 경계를 그대로 넘기고 겹쳐 찍을 기관은 넘기지 않는다", async () => {
    const seen: AnalysisCohortQuery[] = [];
    await run(readerWith(lineage, seen));
    expect(seen[0]).toMatchObject({ rateBasis: "base", baseAmountRange: null, overlayOrganizationIds: [], floorRateMilli: 88_000n });
    expect(seen[0]?.from.toString()).toBe("2026-07-14T15:00:00Z");
    expect(seen[0]?.before.toString()).toBe("2026-09-10T15:00:00Z");
  });

  test("자료가 아직 없으면 빈 달 줄을 0건으로 채우지 않는다", async () => {
    // 낙찰 없는 달과 자료 없는 기간은 사용자가 할 일이 다르다(ADR 0011).
    expect((await run(readerWith(null))).months).toEqual([]);
  });
});
