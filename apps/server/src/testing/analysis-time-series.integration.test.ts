// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501을 함께 쓴다.
// 여기서만 확인되는 것은 SQL이 접는 칸이다 — KST 경계, 명단 범위의 null 처리, 품목 다리, 격리 행 제외,
// 그리고 "밀도 합 = 비교군 표본 수"라는 acceptance 1의 등식은 실제 질의를 돌려야 닫힌다.
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { DrizzleAnalysisTimeSeriesReader } from "../modules/procurement/infrastructure/drizzle/drizzle-analysis-time-series-reader";
import type { AnalysisTimeSeriesQuery } from "../modules/procurement/application/analysis-time-series-reader";
import { kstDayAfter, kstDayStart, kstDate } from "../modules/procurement/domain/kst-day";
import { organizationId } from "../modules/procurement/domain/organization-id";
import { withSeededDatabase } from "../../fixtures/organization-attempts.fixture";
import { analysisExtraSeed as extraSeed } from "../../fixtures/analysis-cohort.fixture";


const baseQuery = {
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
  timeResolution: "day",
  rateBinWidthMilli: 100n,
  targetPointLimit: 5_000,
  // 밀도 갈래를 강제한다. 실제 상한은 2천이라 표본 수천 건을 심지 않으면 그 갈래가 한 번도 안 돈다.
  comparisonPointLimit: 0,
} as const satisfies AnalysisTimeSeriesQuery;

test("분석 시간축 질의가 KST 칸·명단 범위·품목 다리를 실제 PostgreSQL에서 그대로 접는다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisTimeSeriesReader(drizzle({ client }));

    const all = await reader.readTimeSeries(baseQuery);
    // 기관 점 셋과 전국 여섯. 격리된 106과 낙찰 관측이 없는 104는 어느 쪽에도 없다.
    expect(all.targetPoints.map((point) => point.attemptId)).toEqual([200n, 201n, 202n]);
    expect(all.targetTotal).toBe(3);
    expect(all.comparisonTotal).toBe(6);
    // 전국 비교군은 기관 관측을 전부 품으므로 겹침 수가 기관 표본 수와 같다.
    expect(all.overlapCount).toBe(3);
    expect(all.comparisonTruncated).toBe(false);

    if (all.comparison.kind !== "density") throw new Error("밀도여야 한다");
    expect(all.comparison.cells.map((cell) => [cell.fromAt.toString(), cell.rateFromMilli, cell.count])).toEqual([
      // KST 8월 4일 00시. 90.000과 90.050은 같은 0.1%p 칸이다.
      ["2026-08-03T15:00:00Z", 90_000n, 2],
      ["2026-08-03T15:00:00Z", 90_100n, 1],
      ["2026-08-04T15:00:00Z", 90_100n, 2],
      ["2026-08-31T15:00:00Z", 91_000n, 1],
    ]);
    // acceptance 1: 밀도 칸의 합은 비교군 표본 수와 같아야 한다. 표본을 뽑아 놓고 전체인 척하지 않는다.
    expect(all.comparison.cells.reduce((sum, cell) => sum + cell.count, 0)).toBe(all.comparisonTotal);

    // 명단 크기를 모르는 202는 범위를 걸면 빠진다. 미확인을 관측으로 바꾸지 않는다(AGENTS 3).
    const ranged = await reader.readTimeSeries({ ...baseQuery, listCountMin: 12, listCountMax: 24 });
    expect(ranged.targetPoints.map((point) => point.attemptId)).toEqual([201n]);
    expect(ranged.comparisonTotal).toBe(3);
    expect(ranged.overlapCount).toBe(1);

    // 품목은 두 집단에 같게 걸린다. 기관만 걸리고 비교군이 전체 품목이면 두 집단이 다른 질문에
    // 답한다(PDR-0007). 203~205는 다리 행이 없어 `품목 미확인`이다.
    const item = await reader.readTimeSeries({ ...baseQuery, itemFilter: { kind: "atoms", atoms: ["육류"], unknown: false } });
    expect(item.targetPoints.map((point) => point.attemptId)).toEqual([200n, 202n]);
    expect(item.comparisonTotal).toBe(2);

    // 공고가 품목을 말하지 않은 회차만 보는 조건이다. 전체의 3분의 1이라 값으로 고를 수 있어야 한다.
    const unknown = await reader.readTimeSeries({ ...baseQuery, itemFilter: { kind: "unknown" } });
    expect(unknown.targetPoints).toEqual([]);
    expect(unknown.comparisonTotal).toBe(3);

    // 함께 보려는 요청은 둘의 합이며, 조용히 한쪽만 주지 않는다.
    const both = await reader.readTimeSeries({ ...baseQuery, itemFilter: { kind: "atoms", atoms: ["육류"], unknown: true } });
    expect(both.comparisonTotal).toBe(5);

    // 지금 보고 있는 회차는 두 집단 모두에서 빠진다.
    const excluded = await reader.readTimeSeries({ ...baseQuery, excludeAttemptId: 200n });
    expect(excluded.targetTotal).toBe(2);
    expect(excluded.comparisonTotal).toBe(5);

    // 달 눈금에서도 9월 1일 개찰이 8월로 밀리지 않는다.
    const monthly = await reader.readTimeSeries({ ...baseQuery, timeResolution: "month" });
    if (monthly.comparison.kind !== "density") throw new Error("밀도여야 한다");
    expect([...new Set(monthly.comparison.cells.map((cell) => cell.fromAt.toString()))]).toEqual([
      "2026-07-31T15:00:00Z",
      "2026-08-31T15:00:00Z",
    ]);

    // 좁은 범위에서는 실제 점이 온다. 점을 눌러 그 회차로 건너갈 수 있어야 한다.
    const points = await reader.readTimeSeries({ ...baseQuery, comparisonPointLimit: 2_000 });
    if (points.comparison.kind !== "points") throw new Error("점이어야 한다");
    expect(points.comparison.points.map((point) => point.attemptId)).toEqual([200n, 201n, 202n, 203n, 204n, 205n]);

    // 기관 점 상한은 잘린 목록과 잘리기 전 전체 수를 함께 준다.
    const capped = await reader.readTimeSeries({ ...baseQuery, targetPointLimit: 1 });
    expect(capped.targetPoints).toHaveLength(1);
    expect(capped.targetTotal).toBe(3);

    // 계보와 봉인 입력 기준 시각은 같은 활성 build를 가리킨다.
    expect(all.lineage?.buildId).toBe(501n);
    expect(all.sourceCutoffAt?.toString()).toBe("2026-09-04T00:00:00Z");
    expect(all.coverage.map((entry) => [entry.month, entry.target, entry.comparison])).toEqual<string[][]>([
      ["2026-08", "complete", "complete"],
      ["2026-09", "unknown", "unknown"],
    ]);

    // 제외 공고 수는 보유율과 같은 활성 build에서 달마다 따로 읽힌다. 요청 기간 밖의 달은 읽지 않는다.
    expect(all.exclusions.map((entry) => [entry.month, entry.excludedAuctionCount, entry.unresolvedAuctionCount]))
      .toEqual<(string | number)[][]>([["2026-08", 2, 1]]);

    expect(await reader.organizationExists(41n)).toBe(true);
    expect(await reader.organizationExists(99_999n)).toBe(false);
  }, async (client) => {
    await client.unsafe(extraSeed);
    await client.unsafe(`
  insert into mart.build_exclusion_month (build_id, month_kst, excluded_auction_count, unresolved_auction_count)
  values (501, '2026-08-01', 2, 1), (501, '2026-12-01', 5, 5);
`);
  });
}, 180_000);

test("지역 비교는 체계가 고른 열로만 좁히고 번역되지 않은 회차를 그 모집단에서 뺀다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisTimeSeriesReader(drizzle({ client }));

    const sido = await reader.readTimeSeries({
      ...baseQuery,
      comparisonScope: { kind: "region", scheme: "eat:auction-location-sido", codeValueId: 48n },
    });
    // 205는 지역이 번역되지 않아 전국 여섯 중 다섯만 이 모집단에 든다.
    expect(sido.comparisonTotal).toBe(5);
    expect(sido.targetTotal).toBe(3);
    expect(sido.overlapCount).toBe(3);

    const sigungu = await reader.readTimeSeries({
      ...baseQuery,
      comparisonScope: { kind: "region", scheme: "eat:auction-location-sigungu", codeValueId: 49n },
    });
    expect(sigungu.comparisonTotal).toBe(4);
    // 기관의 셋 중 202는 다른 시군구라 겹치지 않는다. 지역 비교에서는 겹침이 기관 표본 수와 다르다.
    expect(sigungu.overlapCount).toBe(2);
    expect(sigungu.targetTotal).toBe(3);

    // 같은 숫자라도 체계가 다르면 다른 구역이다. 48은 시도에만 있고 49는 시군구에만 있다(AGENTS 6).
    expect(await reader.regionExists("eat:auction-location-sido", 48n)).toBe(true);
    expect(await reader.regionExists("eat:auction-location-sido", 49n)).toBe(false);
    expect(await reader.regionExists("eat:auction-location-sigungu", 49n)).toBe(true);
    expect(await reader.regionExists("eat:auction-location-sigungu", 48n)).toBe(false);

    // 비교군 보유율은 그 지역 행만 본다. 지역 행이 없는 달은 기관 쪽 판정으로 메우지 않는다.
    expect(sido.coverage.map((entry) => [entry.month, entry.target, entry.comparison])).toEqual<string[][]>([
      ["2026-08", "complete", "none"],
      ["2026-09", "unknown", "complete"],
    ]);
  }, async (client) => {
    await client.unsafe(extraSeed);
  });
}, 180_000);

test("겹쳐 찍을 기관은 모집단을 바꾸지 않고 요청 순서대로 점만 더한다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisTimeSeriesReader(drizzle({ client }));

    const overlaid = await reader.readTimeSeries({ ...baseQuery, overlayOrganizationIds: [43n, 41n] });
    // 표본 수는 그대로다. 표시 축이 모집단을 바꾸면 기관을 고를 때마다 수가 흔들린다(PDR-0007).
    expect(overlaid.targetTotal).toBe(3);
    expect(overlaid.comparisonTotal).toBe(6);
    // 요청한 순서로 온다. 화면의 번호 배지가 사용자가 고른 순서를 말하기 때문이다.
    expect(overlaid.overlays.map((series) => series.organizationId)).toEqual([43n, 41n]);
    expect(overlaid.overlays.map((series) => series.name)).toEqual(["다른 학교", "창원 남산초등학교"]);
    expect(overlaid.overlays.map((series) => series.points.map((point) => point.attemptId)))
      .toEqual([[203n, 204n, 205n], [200n, 201n, 202n]]);
    expect(overlaid.overlays.every((series) => !series.truncated)).toBe(true);

    // 고른 기관의 회차가 조건에 하나도 없으면 빈 묶음으로 남는다. 목록에서 사라지면 사용자는 고르기가
    // 실패한 것으로 읽지만, 실제로는 그 조건에 회차가 없는 것이다(AGENTS 3).
    const missing = await reader.readTimeSeries({
      ...baseQuery,
      overlayOrganizationIds: [43n],
      itemFilter: { kind: "atoms", atoms: ["농산물"], unknown: false },
    });
    expect(missing.overlays.map((series) => series.points.length)).toEqual([0]);
  }, async (client) => {
    await client.unsafe(extraSeed);
  });
}, 180_000);
