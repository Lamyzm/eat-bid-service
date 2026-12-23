import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, Temporal } from "@eatbid/domain";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import { kstDate } from "../domain/kst-day";
import { organizationId } from "../domain/organization-id";
import type { AnalysisDistributionQuery, AnalysisDistributionReader } from "./analysis-distribution-reader";
import type { AnalysisTimeSeriesReader } from "./analysis-time-series-reader";
import { FindAnalysisDistribution, type FindAnalysisDistributionInput } from "./find-analysis-distribution";
import type { MartBuildLineage } from "./mart-build-lineage";

const lineage: MartBuildLineage = {
  buildId: 501n,
  sourceReleaseId: "00000000-0000-0000-0000-000000000501",
  calcVersion: "mart-r2",
  computedAt: Temporal.Instant.from("2026-09-20T00:00:00Z"),
  coverage: null,
  regionScheme: null,
};

const input: FindAnalysisDistributionInput = {
  targetOrganizationId: organizationId(41n),
  excludeAttemptId: null,
  period: { from: kstDate("2026-08-01"), to: kstDate("2026-09-30") },
  dateBasis: "opened",
  comparisonScope: { kind: "national" },
  floorRate: bidRate(canonicalDecimal("87.500", 3)),
  awardMethodCodeValueId: 31n,
  listCountMin: null,
  listCountMax: null,
  itemFilter: { kind: "all" },
  rateBasis: "assessment",
  baseAmountRange: null,
  summary: null,
};

const axes = { organizationExists: async () => true, regionExists: async () => true } as unknown as AnalysisTimeSeriesReader;

const median = { basis: "base" as const, rate: baseRelativeBidRate(canonicalDecimal("88.1234", 4)) };

function readerWith(active: MartBuildLineage | null, seen: AnalysisDistributionQuery[] = []): AnalysisDistributionReader {
  return {
    readDistribution: async (query) => {
      seen.push(query);
      return {
        lineage: active,
        target: new Map([[-1, 1], [0, 2], [10, 1]]),
        comparison: new Map([[0, 5], [3, 4]]),
        targetSummary: query.summary === null ? null : { median, belowCount: 1 },
        comparisonSummary: query.summary === null ? null : { median: null, belowCount: 0 },
      };
    },
  };
}

const run = (reader: AnalysisDistributionReader, request: FindAnalysisDistributionInput = input) =>
  new EffectRunner().run(new FindAnalysisDistribution(reader, axes).execute(request));

describe("분석 낙찰값 분포 use case", () => {
  test("구간은 하한율에서 시작하는 0.1%p 열 칸이고 두 집단이 같은 경계를 쓴다", async () => {
    const result = await run(readerWith(lineage));
    expect(result.bins).toHaveLength(10);
    expect(result.bins[0]).toMatchObject({ fromMilli: 87_500n, toMilli: 87_600n, targetCount: 2, comparisonCount: 5 });
    expect(result.bins[3]?.comparisonCount).toBe(4);
  });

  test("칸 밖은 따로 세고 전체는 칸과 칸 밖을 모두 더한 수다", async () => {
    const result = await run(readerWith(lineage));
    expect(result.targetOutside).toEqual({ below: 1, above: 1 });
    expect(result.targetTotal).toBe(4);
    expect(result.comparisonTotal).toBe(9);
  });

  test("자료가 아직 없으면 빈 칸 열 개를 0으로 채우지 않는다", async () => {
    // 관측 0건과 아직 발행되지 않음은 사용자가 할 일이 다르다(ADR 0011).
    expect((await run(readerWith(null))).bins).toEqual([]);
  });

  test("기초금액 대비 축은 하한율 2.2%p 아래에서 시작하는 0.1%p 예순네 칸이고 위 밖은 예순넷째 자리에 모인다", async () => {
    const seen: AnalysisDistributionQuery[] = [];
    const result = await run(readerWith(lineage, seen), { ...input, rateBasis: "base" });
    expect(seen[0]).toMatchObject({ rateBasis: "base", binFromMilli: 85_300n, binWidthMilli: 100n, binCount: 64 });
    expect(result.bins).toHaveLength(64);
    expect(result.bins[0]).toMatchObject({ fromMilli: 85_300n, toMilli: 85_400n });
    expect(result.bins[63]?.toMilli).toBe(91_700n);
    // 판 밖 번호는 축의 칸 수를 따른다. 사정률의 10번은 이 축에서는 판 안의 칸이다.
    expect(result.targetOutside).toEqual({ below: 1, above: 0 });
    expect(result.bins[10]?.targetCount).toBe(1);
  });

  test("기초금액 대비 첫 칸은 하한율 90%면 87.8, 88%면 85.8이다 — 공고 상세 시안의 창(하한 −2.2%p~+2.6%p)이 앞 마흔여덟 칸과 맞는다", async () => {
    const first = async (floor: string) =>
      (await run(readerWith(lineage), { ...input, rateBasis: "base", floorRate: bidRate(canonicalDecimal(floor, 3)) })).bins;
    const ninety = await first("90.000");
    expect([ninety[0]?.fromMilli, ninety[47]?.toMilli]).toEqual([87_800n, 92_600n]);
    const eightyEight = await first("88.000");
    expect([eightyEight[0]?.fromMilli, eightyEight[47]?.toMilli]).toEqual([85_800n, 90_600n]);
  });

  test("요약을 물으면 집단마다 가운데 값과 기준보다 낮은 수를 그대로 싣고, 묻지 않으면 싣지 않는다", async () => {
    const asked = await run(readerWith(lineage), { ...input, rateBasis: "base", summary: { below: median } });
    expect(asked.targetSummary).toEqual({ median, belowCount: 1 });
    expect(asked.comparisonSummary).toEqual({ median: null, belowCount: 0 });
    const plain = await run(readerWith(lineage));
    expect(plain.targetSummary).toBeNull();
    expect(plain.comparisonSummary).toBeNull();
  });

  test("요약 기준 값의 축이 분포 축과 다르면 조회하지 않고 결함으로 실패한다", async () => {
    // 계약과 controller가 축을 맞추므로 여기 닿으면 결함이다. 다른 분모의 값으로 기준을 세우지 않는다.
    const seen: AnalysisDistributionQuery[] = [];
    await expect(run(readerWith(lineage, seen), { ...input, rateBasis: "assessment", summary: { below: median } })).rejects.toThrow();
    expect(seen).toHaveLength(0);
  });

  test("자료가 없으면 요약도 모른다 — 낮은 회차 0건으로 채우지 않는다", async () => {
    const result = await run(readerWith(null), { ...input, summary: { below: null } });
    expect(result.targetSummary).toEqual({ median: null, belowCount: null });
    expect(result.comparisonSummary).toEqual({ median: null, belowCount: null });
  });
});
