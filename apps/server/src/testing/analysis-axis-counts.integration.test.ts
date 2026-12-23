// docker PostgreSQL이 필요한 통합 테스트이며 `organization-attempts.fixture.ts`의 build 501과 분석 코호트 표본을 쓴다. 조건 사전의 하한율·참여
// 업체 수·기초금액 선택지 건수가 각각 "그 축 하나만 푼 집합"과 같은지 — 한 번의 훑기에서 선택지마다 다른 두 축의 지금 조건을 거는지 — 를 실제
// 질의로 본다(#1245).
import { expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import type { AnalysisConditionOptionsQuery } from "../modules/procurement/application/analysis-condition-options-reader";
import { kstDayAfter, kstDayStart, kstDate } from "../modules/procurement/domain/kst-day";
import { organizationId } from "../modules/procurement/domain/organization-id";
import { DrizzleAnalysisConditionOptionsReader } from "../modules/procurement/infrastructure/drizzle/drizzle-analysis-condition-options-reader";
import { baseAmountRange } from "../modules/procurement/shared/base-amount-near/application/base-amount-range";
import { analysisBaseRateSeed, analysisExtraSeed } from "../../fixtures/analysis-cohort.fixture";
import { withSeededDatabase } from "../../fixtures/organization-attempts.fixture";

/** 205를 하한 88% 회차로 옮긴다 — 하한율 선택지 88%의 건수가 생긴다. 명단 크기는 200:10·201:20·202:모름·203:15·204:30이다. */
const floorSeed = `update mart.org_round_summary set floor_rate = 88.000 where build_id = 501 and auction_attempt_id = 205;`;

const near = baseAmountRange(krw(canonicalDecimal("1000000.00", 2)));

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
  sido: null,
  organizationQuery: null,
  organizationLimit: 50,
  axisCounts: {
    floorRatesMilli: [90_000n, 88_000n],
    listCountBands: [{ min: 0, max: 29 }, { min: 30, max: 59 }, { min: 60, max: null }],
    baseAmountNear: near,
  },
} as const satisfies AnalysisConditionOptionsQuery;

test("하한율·참여 업체 수·기초금액 선택지 건수는 각각 그 축 하나만 푼 집합에서 세고 다른 두 축의 지금 조건은 그대로다", async () => {
  await withSeededDatabase(async ({ client }) => {
    const reader = new DrizzleAnalysisConditionOptionsReader(drizzle({ client }));
    const open = await reader.readConditionOptions(query);
    expect(open.axisCounts?.floorRates.map((entry) => [entry.floorRateMilli, entry.count])).toEqual([[90_000n, 5], [88_000n, 1]]);
    // 명단 크기를 모르는 202는 전체에는 들고 어느 구간에도 들지 않는다.
    expect(open.axisCounts?.listCount.all).toBe(5);
    expect(open.axisCounts?.listCount.bands.map((band) => band.count)).toEqual([3, 1, 0]);
    // 기준 100만 원의 0.5배~2배다. 203(200만 원)은 윗끝이라 들고 204(500만 원)는 빠진다.
    expect(open.axisCounts?.baseAmount.all).toBe(5);
    expect(open.axisCounts?.baseAmount.near?.count).toBe(4);

    // 명단 0~29곳과 기초금액 범위를 건 채로 센다. 하한율 칸은 두 조건을, 명단 칸은 기초금액을, 기초금액 칸은 명단을 건다.
    const narrowed = await reader.readConditionOptions({ ...query, listCountMin: 0, listCountMax: 29, baseAmountRange: near });
    expect(narrowed.axisCounts?.floorRates.map((entry) => entry.count)).toEqual([3, 1]);
    expect(narrowed.axisCounts?.listCount.all).toBe(4);
    expect(narrowed.axisCounts?.listCount.bands.map((band) => band.count)).toEqual([3, 0, 0]);
    expect(narrowed.axisCounts?.baseAmount.all).toBe(3);
    expect(narrowed.axisCounts?.baseAmount.near?.count).toBe(3);

    // 묻지 않으면 세지 않는다.
    expect((await reader.readConditionOptions({ ...query, axisCounts: null })).axisCounts).toBeNull();
  }, async (client) => {
    await client.unsafe(analysisExtraSeed);
    await client.unsafe(analysisBaseRateSeed);
    await client.unsafe(floorSeed);
  });
}, 180_000);
