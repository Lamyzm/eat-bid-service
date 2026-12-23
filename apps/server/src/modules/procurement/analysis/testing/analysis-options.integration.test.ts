// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501과 분석 코호트 표본을 쓴다.
// 여기서만 확인되는 것은 축 하나만 푼 집합의 SQL이다 — 사전 기준 왼쪽 조인의 0건 지역, 번역되지 않은 회차의 따로 세기, 품목 다리의
// 미확인, 그리고 `전체 품목`을 원자별 건수와 한 문장에서 겹치지 않게 세는지는 실제 질의를 돌려야 닫힌다. 기대값은 판을 나누기 전
// 조건 사전 한 조회가 내던 값과 같다(#1011, 나누기 전후를 같은 표본 16가지로 견준 뒤 옮겼다).
import { expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import type { AnalysisCohortQuery } from "../../application/analysis-time-series-reader";
import { kstDayAfter, kstDayStart, kstDate } from "../../domain/kst-day";
import { organizationId } from "../../domain/organization-id";
import { DrizzleAnalysisOptionReader } from "../infrastructure/drizzle/drizzle-analysis-option-reader";
import { analysisExtraSeed } from "../../../../../fixtures/analysis-cohort.fixture";
import { withSeededDatabase } from "../../../../../fixtures/organization-attempts.fixture";

const cohort = {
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

const inSigungu = {
  ...cohort,
  comparisonScope: { kind: "region", scheme: "eat:auction-location-sigungu", codeValueId: 49n },
} as const satisfies AnalysisCohortQuery;

const meatOnly = { ...cohort, itemFilter: { kind: "atoms", atoms: ["육류"], unknown: false } } as const satisfies AnalysisCohortQuery;

test("지역 선택지는 지역 축만 푼 집합에서 시도·시군구를 세고 번역되지 않은 회차를 따로 센다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisOptionReader(drizzle({ client }));

    const all = await reader.readRegionOptions({ ...cohort, sido: null });
    // 전국 비교에는 고른 지역이 없다. 빈 자리를 코드값 0 같은 값으로 채우지 않는다.
    expect(all.selectedRegion).toBeNull();
    // 목록은 사전이 기준이라 조건에 회차가 없는 시도도 0으로 남는다. 0건이 사라지면 사용자는 그
    // 지역이 없는 것인지 조건 때문에 빠진 것인지 알 수 없다.
    expect(all.sido.map((region) => [region.code, region.count])).toEqual([["48", 5]]);
    // 205는 공고지역이 번역되지 않은 회차다. 어느 시도에도 넣지 않고 따로 센다(ADR 0035 결정 6).
    expect(all.regionUnobservedCount).toBe(1);
    expect(all.sigungu).toEqual([]);
    expect(all.lineage?.buildId).toBe(501n);

    // 시도를 고르면 그 시도 안의 시군구만 선다. 49는 넷, 50은 하나다.
    const expanded = await reader.readRegionOptions({ ...cohort, sido: 48n });
    expect(expanded.sigungu.map((region) => [region.code, region.count])).toEqual([["48120", 4], ["48250", 1]]);

    // 조건을 좁혀 회차가 하나도 없는 시군구도 목록에 0으로 남는다. 고를 수 있어야 "이 조건으로는
    // 여기 자료가 없다"를 보고 조건을 풀 판단을 한다(시안 h-conditions의 회색 0건).
    const narrowed = await reader.readRegionOptions({
      ...cohort,
      sido: 48n,
      itemFilter: { kind: "atoms", atoms: ["농산물"], unknown: false },
    });
    expect(narrowed.sigungu.map((region) => [region.code, region.count])).toEqual([["48120", 1], ["48250", 0]]);

    // 지역 건수는 지역 축을 푼 집합이라 좁히기 전과 같다. 고른 시군구의 이름은 판이 함께 준다.
    const inRegion = await reader.readRegionOptions({ ...inSigungu, sido: null });
    expect(inRegion.sido.map((region) => region.count)).toEqual([5]);
    expect(inRegion.selectedRegion?.region.code).toBe("48120");
    expect(inRegion.selectedRegion?.region.scheme).toBe("eat:auction-location-sigungu");
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
  });
}, 180_000);

test("품목 선택지는 품목 축만 푼 집합에서 원자·미확인·전체를 한 문장으로 센다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisOptionReader(drizzle({ client }));

    const all = await reader.readItemOptions(cohort);
    // 품목 다리 행이 없는 셋이 `품목 미확인`이다. 원자는 어휘 순서로 여덟 전부가 0까지 실린다.
    expect(all.items.filter((item) => item.count > 0).map((item) => [item.atom, item.count]))
      .toEqual([["육류", 2], ["농산물", 1]]);
    expect(all.items).toHaveLength(8);
    expect(all.unknownCount).toBe(3);
    // 전체는 회차 수다. 전국·품목 전체라 지역 판의 시도 합 5와 미확인 1을 더한 값과 같다.
    expect(all.totalCount).toBe(6);
    expect(all.lineage?.buildId).toBe(501n);

    // 품목을 걸어도 **품목 건수는 그 축을 푼 집합**에서 센다. 걸린 조건으로 세면 고른 품목만 남아
    // "이걸로 바꾸면 몇 건"이라는 약속이 깨진다(EAT-241). 전체도 같은 집합이다.
    const filtered = await reader.readItemOptions(meatOnly);
    expect(filtered.items.filter((item) => item.count > 0).map((item) => [item.atom, item.count]))
      .toEqual([["육류", 2], ["농산물", 1]]);
    expect(filtered.totalCount).toBe(6);

    // 지역을 좁히면 품목 건수도 그 지역 안에서 센다. 205는 지역이 없어 빠진다.
    const inRegion = await reader.readItemOptions(inSigungu);
    expect(inRegion.items.filter((item) => item.count > 0).map((item) => [item.atom, item.count]))
      .toEqual([["육류", 1], ["농산물", 1]]);
    expect(inRegion.unknownCount).toBe(2);
    expect(inRegion.totalCount).toBe(4);

    // 맞는 회차가 없어도 전체 행은 0으로 온다. 원자 여덟도 0으로 남는다.
    const empty = await reader.readItemOptions({
      ...cohort,
      from: kstDayStart(kstDate("2020-01-01")),
      before: kstDayAfter(kstDate("2020-01-31")),
    });
    expect(empty.totalCount).toBe(0);
    expect(empty.unknownCount).toBe(0);
    expect(empty.items.every((item) => item.count === 0)).toBe(true);
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
  });
}, 180_000);

test("원자 여럿을 가진 회차도 품목 전체에서는 한 번만 센다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisOptionReader(drizzle({ client }));
    const all = await reader.readItemOptions(cohort);
    // 200은 육류와 농산물을 함께 가진다. 원자별로는 두 번 서지만 회차는 하나다.
    expect(all.items.filter((item) => item.count > 0).map((item) => [item.atom, item.count]))
      .toEqual([["육류", 2], ["농산물", 2]]);
    expect(all.unknownCount).toBe(3);
    const atomSum = all.items.reduce((sum, item) => sum + item.count, 0);
    // 원자별 합과 미확인을 더하면 7이지만 회차는 여섯이다. 합으로 전체를 만들면 한 회차를 두 번 센다.
    expect(atomSum + all.unknownCount).toBe(7);
    expect(all.totalCount).toBe(6);
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
    await client.unsafe("insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id) values (501, 200, 9)");
  });
}, 180_000);

test("기관 선택지는 걸린 조건 그대로 고른 지역 안의 기관을 세고 이름으로 좁힌다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisOptionReader(drizzle({ client }));
    const options = { organizationQuery: null, organizationLimit: 50 } as const;

    // 수가 같으면 이름 순이다. `다른 학교`가 `창원 남산초등학교`보다 앞이라 43이 먼저 선다.
    const all = await reader.readOrganizationOptions({ ...cohort, ...options });
    expect(all.organizations.map((option) => [option.organizationId, option.count])).toEqual([[43n, 3], [41n, 3]]);
    expect(all.truncated).toBe(false);
    expect(all.lineage?.buildId).toBe(501n);

    // 상한보다 하나 더 읽어 잘렸다는 사실을 안다. 잘라 놓고 전부인 척하지 않는다.
    const limited = await reader.readOrganizationOptions({ ...cohort, ...options, organizationLimit: 1 });
    expect(limited.organizations.map((option) => option.organizationId)).toEqual([43n]);
    expect(limited.truncated).toBe(true);

    // 기관 목록은 걸린 조건 그대로다. 고른 품목의 회차가 있는 기관만 겹쳐 찍을 수 있다.
    const filtered = await reader.readOrganizationOptions({ ...meatOnly, ...options });
    expect(filtered.organizations.map((option) => option.organizationId)).toEqual([41n]);

    // 지역을 좁히면 기관도 그 지역 안에서만 선다. 205는 지역이 없어 43의 수가 준다.
    const inRegion = await reader.readOrganizationOptions({ ...inSigungu, ...options });
    expect(inRegion.organizations.map((option) => [option.organizationId, option.count])).toEqual([[43n, 2], [41n, 2]]);

    // 이름으로 좁힌다. 검색은 `strpos`라 `like` 메타문자가 열리지 않는다.
    const searched = await reader.readOrganizationOptions({ ...cohort, ...options, organizationQuery: "없는이름" });
    expect(searched.organizations).toEqual([]);
    // 이름은 관측 라벨에서 찾는다. 옛 이름으로는 안 찾아진다 — 가장 나중 관측 하나만 그 기관의 이름이다(EAT-278).
    const named = await reader.readOrganizationOptions({ ...cohort, ...options, organizationQuery: "남산" });
    expect(named.organizations.map((option) => option.organizationId)).toEqual([41n]);
    const stale = await reader.readOrganizationOptions({ ...cohort, ...options, organizationQuery: "옛 이름" });
    expect(stale.organizations).toEqual([]);
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
  });
}, 180_000);
