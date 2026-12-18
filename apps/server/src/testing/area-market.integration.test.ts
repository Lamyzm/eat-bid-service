// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 참가제한지역 넷과 지역 회차 mart build 하나를 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 50건 하한이 지역마다 갈리는지, 짝수 표본 가운데값이 double 근사가 아니라 정확한지, 조건 칸마다
// 바꾸면 남는 건수, 시도 묶음·도형 매핑, 내 지역·내 성적이 같은 build에서 나오는지(#926).
import { describe, expect, test } from "bun:test";
import {
  areaDistributionV1ResponseSchema,
  areaOrganizationsV1ResponseSchema,
  areaSummaryV1ResponseSchema,
  areaWinnersV1ResponseSchema,
  myAreaRecordV1ResponseSchema,
  myAreasOverviewV1ResponseSchema,
  nationalAreasV1ResponseSchema,
} from "@eatbid/contracts";
import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { AreaMarket, AreaMarketAreaNotFound } from "../modules/procurement/application/area-market";
import { baseAmountBandOf } from "../modules/procurement/application/area-market-figure";
import { MyAreaMarket } from "../modules/procurement/application/area-market-mine";
import type { AreaConditions } from "../modules/procurement/application/area-market-reader";
import { DrizzleAreaMarketReader } from "../modules/procurement/infrastructure/drizzle/drizzle-area-market-reader";
import { DrizzleBusinessAreaReader } from "../modules/procurement/infrastructure/drizzle/drizzle-business-area-reader";
import {
  toAreaDistributionResponse,
  toAreaOrganizationsResponse,
  toAreaSummaryResponse,
  toAreaWinnersResponse,
  toMyAreaRecordResponse,
  toMyAreasOverviewResponse,
  toNationalAreasResponse,
} from "../modules/procurement/presentation/http/area-market.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

const SIDO = 7660n;
const BIG = 7661n;
const SMALL = 7662n;
const MINE = 7663n;
const OTHER_SIDO = 7670n;
const BUILD = 926n;
const NOW = Temporal.Instant.from("2026-12-14T03:30:00Z");

/**
 * 지역 회차 mart build 하나다. 기준 시각 2026-12-14 12:00 KST라 12달은 2025-12-15~2026-12-14, 6달은 2026-06-15~2026-12-14다.
 * - BIG(김해시): 낙찰 50건. 하한선 위 0.1000이 25건, 0.2001이 25건 → 정확한 가운데 0.15005 → 넷째 자리 0.1501(double이면 0.1500).
 *   하한율 90%가 30건(2026-07~)·88%가 20건(2026-01~), 참여 4·5 반반 → 4.5. 그중 10건은 시도 전체(SIDO)에도 함께 열렸다.
 * - SMALL(양산시): 낙찰 49건 → too-few.
 * - MINE(밀양시): own-bid 회차 8104(명단 미관측 아님, 내 업체 1등, 하한선 차 모름)·8106(내 업체 낙찰, +0.9910).
 * - SIDO(경남/전체): BIG의 함께 연 10건. OTHER_SIDO(서울/전체): 공고 없음 — 도형 매핑도 없다.
 */
const areaSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7650, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated'),
    (7655, 'svg-maps:south-korea-sido', '@svg-maps/south-korea', 'source-versioned', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${SIDO}, 7650, '15000'), (${BIG}, 7650, '15653'), (${SMALL}, 7650, '15654'),
    (${MINE}, 7650, '15655'), (${OTHER_SIDO}, 7650, '01000'), (7656, 7655, 'south-gyeongsang');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
  values (${SIDO}, '경남/전체', 'ko', '2026-12-01T00:00:00Z', 6101), (${BIG}, '경남/김해시', 'ko', '2026-12-01T00:00:00Z', 6101);
  insert into core.code_mapping (from_code_value_id, to_code_value_id, relation, valid_from, evidence_observation_id, status)
  values (${SIDO}, 7656, 'exact', '2012-06-30T15:00:00Z', 6101, 'reviewed');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9104, ${MINE}, 'eligibility_area'), (9106, ${MINE}, 'eligibility_area');
  update core.auction_revision set planned_amount = 495000.00, floor_rate = 88.000 where auction_revision_id = 9106;
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000000926', 'eat-926', 'release-926', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (${BUILD}, 'eligibility_round', '00000000-0000-4000-9000-000000000926', 'mart-r13', '${"a".repeat(40)}',
    'eat:eligibility-area', 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, award_method_code_value_id, floor_rate,
     base_amount, currency, participant_count, bid_count, below_floor_bid_count, result, winner_supplier_party_id,
     awarded_bid_rate, above_floor_pp, joint_area, whole_sido)
  select ${BUILD}, 20000 + n, ${BIG},
         case when n <= 30 then timestamptz '2026-07-01T02:00:00Z' else timestamptz '2026-01-05T02:00:00Z' end + (n || ' hours')::interval,
         100 + n % 3, null, case when n <= 30 then 90.000 else 88.000 end,
         case when n <= 20 then 20000000.00 else 3000000.00 end, 'KRW',
         case when n % 2 = 0 then 4 else 5 end, 10, case when n <= 5 then 1 else 0 end, 'awarded', 300 + n % 2,
         90.1000, case when n % 2 = 0 then 0.1000 else 0.2001 end, n <= 10, false
    from generate_series(1, 50) as n;
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, floor_rate, result,
     above_floor_pp, participant_count, joint_area, whole_sido)
  select ${BUILD}, 20000 + n, ${SIDO}, timestamptz '2026-07-01T02:00:00Z' + (n || ' hours')::interval, 100 + n % 3, 90.000, 'awarded',
         case when n % 2 = 0 then 0.1000 else 0.2001 end, case when n % 2 = 0 then 4 else 5 end, true, true
    from generate_series(1, 10) as n;
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, floor_rate, result,
     above_floor_pp, participant_count, joint_area, whole_sido)
  select ${BUILD}, 21000 + n, ${SMALL}, timestamptz '2026-08-01T02:00:00Z' + (n || ' hours')::interval, 200, 90.000, 'awarded',
         0.3000, 6, false, false
    from generate_series(1, 49) as n;
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, floor_rate, base_amount, currency,
     result, winner_supplier_party_id, above_floor_pp, joint_area, whole_sido)
  values (${BUILD}, 8104, ${MINE}, '2026-09-08T05:00:00Z', 41, null, 500000.00, 'KRW', 'not-awarded', null, null, false, false),
    (${BUILD}, 8106, ${MINE}, '2026-09-10T05:00:00Z', 43, 88.000, 500000.00, 'KRW', 'awarded', 7701, 0.9910, false, false);
  insert into mart.eligibility_area_period_summary
    (build_id, eligibility_area_code_value_id, period, period_from_kst, period_through_kst, round_count, organization_count,
     awarded_round_count, participant_count_median, awarded_bid_rate_median, above_floor_pp_median, bid_count, below_floor_bid_count)
  values (${BUILD}, ${MINE}, '12m', '2025-12-15', '2026-12-14', 2, 2, 1, null, null, 0.9910, 0, 0);
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 111 where build_id = ${BUILD};
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id = ${BUILD};
`;

const areaDatabase = disposableDatabase({
  task: "issue926-area-market",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner);
    await owner.unsafe(areaSeed);
  },
});

const none: AreaConditions = { awardMethodId: null, floorRate: null, itemId: null, baseAmountBand: null };
const rate = (text: string) => bidRate(canonicalDecimal(text, 3));

describe("심화 분석 지역 PostgreSQL 읽기(#926)", () => {
  test("지역 요약은 50건이면 정확한 가운데값을, 49건이면 too-few를 내고 meta가 build 계보·기간·셈 판·표본 수를 싣는다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const market = new AreaMarket(new DrizzleAreaMarketReader(drizzle({ client: api })), fixedClock(NOW));
      const big = areaSummaryV1ResponseSchema.parse(toAreaSummaryResponse(
        await Effect.runPromise(market.summary({ eligibilityAreaId: BIG, period: "12m", conditions: none }))));
      expect(big.summary.aboveFloorPp).toEqual({ kind: "value", value: { value: "0.1501", unit: "percentage-points" }, count: 50 });
      expect(big.summary.participants).toEqual({ kind: "value", value: "4.5", count: 50 });
      expect(big.summary.belowFloor).toEqual({
        kind: "value", value: { value: "0.010000", unit: "ratio" }, belowFloorBidCount: 5, bidCount: 500, count: 50,
      });
      expect([big.summary.auctionCount, big.summary.organizationCount, big.summary.jointAreaCount, big.summary.withWholeSidoCount])
        .toEqual([50, 3, 10, 10]);
      expect(big.area).toMatchObject({ area: { code: "15653", label: "경남/김해시" }, sido: { code: "15000", label: "경남/전체" }, wholeSido: false });
      expect(big.meta).toEqual({
        lineage: {
          buildId: "926", sourceReleaseId: "00000000-0000-4000-9000-000000000926", calcVersion: "mart-r13",
          computedAt: "2026-12-14T03:05:00Z", coverage: null, regionScheme: "eat:eligibility-area",
        },
        period: { period: "12m", fromKst: "2025-12-15", throughKst: "2026-12-14" },
        calculationVersion: "area-market-1",
        sampleCount: 50,
      });

      const small = areaSummaryV1ResponseSchema.parse(toAreaSummaryResponse(
        await Effect.runPromise(market.summary({ eligibilityAreaId: SMALL, period: "12m", conditions: none }))));
      expect(small.summary.aboveFloorPp).toEqual({ kind: "too-few", count: 49 });
      expect(small.summary.participants).toEqual({ kind: "too-few", count: 49 });

      const missing = await Effect.runPromise(Effect.flip(market.summary({ eligibilityAreaId: 7656n, period: "12m", conditions: none })));
      expect(missing).toBeInstanceOf(AreaMarketAreaNotFound);
    });
  }, 180_000);

  test("조건 칸마다 그 칸 하나를 바꾸면 남는 건수(ifToggled)를 세고, 조건이 표본을 50 아래로 내리면 too-few가 된다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const market = new AreaMarket(new DrizzleAreaMarketReader(drizzle({ client: api })), fixedClock(NOW));
      const conditions: AreaConditions = { ...none, floorRate: rate("90.000"), baseAmountBand: baseAmountBandOf("10m-30m") };
      const read = areaSummaryV1ResponseSchema.parse(toAreaSummaryResponse(
        await Effect.runPromise(market.summary({ eligibilityAreaId: BIG, period: "12m", conditions }))));
      // 하한율 90%이고 기초금액 1천만~3천만(2천만 원인 1~20번) → 20건.
      expect(read.meta.sampleCount).toBe(20);
      expect(read.summary.aboveFloorPp).toEqual({ kind: "too-few", count: 20 });
      expect(read.facets.periods).toEqual([{ period: "12m", count: 20 }, { period: "6m", count: 20 }]);
      expect(read.facets.floorRates.map((row) => [row.floorRate.value, row.applied, row.ifToggled])).toEqual([
        // 켜진 90%를 끄면 기초금액 칸만 남아 20건, 88%로 바꾸면 88%이면서 2천만 원인 공고가 없어 0건이다.
        ["90.000", true, 20], ["88.000", false, 0],
      ]);
      expect(read.facets.baseAmountBands.map((row) => [row.band, row.applied, row.ifToggled])).toEqual([
        ["under-5m", false, 10], ["5m-10m", false, 0], ["10m-30m", true, 30], ["30m-50m", false, 0], ["50m-plus", false, 0],
      ]);
      expect(read.facets.baseAmountBands[2]).toMatchObject({ min: { amount: "10000000.00" }, max: { amount: "30000000.00" } });

      const recent = areaSummaryV1ResponseSchema.parse(toAreaSummaryResponse(
        await Effect.runPromise(market.summary({ eligibilityAreaId: BIG, period: "6m", conditions: none }))));
      expect(recent.meta.period).toEqual({ period: "6m", fromKst: "2026-06-15", throughKst: "2026-12-14" });
      expect(recent.meta.sampleCount).toBe(30);
    });
  }, 180_000);

  test("분포는 하한선 기준 구간과 달마다 숫자를 같은 기간·조건으로 내고 표본이 50 아래면 구간을 비운다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const market = new AreaMarket(new DrizzleAreaMarketReader(drizzle({ client: api })), fixedClock(NOW));
      const read = areaDistributionV1ResponseSchema.parse(toAreaDistributionResponse(
        await Effect.runPromise(market.distribution({ eligibilityAreaId: BIG, period: "12m", conditions: none }))));
      expect(read.tooFew).toBe(false);
      expect(read.bins).toHaveLength(24);
      expect(read.bins.filter((bin) => bin.count > 0).map((bin) => [bin.fromPp?.value, bin.toPp?.value, bin.count])).toEqual([
        ["0.1000", "0.1500", 25], ["0.2000", "0.2500", 25],
      ]);
      expect(read.months).toHaveLength(13);
      expect(read.months[0]).toEqual({ month: "2025-12", auctionCount: 0, aboveFloorPp: { kind: "too-few", count: 0 } });
      expect(read.months.find((month) => month.month === "2026-07")?.auctionCount).toBe(30);

      // 고운 칸(core9)은 0~+0.3%p를 0.01%p로 센다. 0.2001은 [0.20, 0.21) 칸이다.
      const fine = areaDistributionV1ResponseSchema.parse(toAreaDistributionResponse(await Effect.runPromise(
        market.distribution({ eligibilityAreaId: BIG, period: "12m", conditions: none }, "fine"))));
      expect(fine.bins).toHaveLength(32);
      expect(fine.bins.filter((bin) => bin.count > 0).map((bin) => [bin.fromPp?.value, bin.toPp?.value, bin.count])).toEqual([
        ["0.1000", "0.1100", 25], ["0.2000", "0.2100", 25],
      ]);

      const small = areaDistributionV1ResponseSchema.parse(toAreaDistributionResponse(
        await Effect.runPromise(market.distribution({ eligibilityAreaId: SMALL, period: "12m", conditions: none }))));
      expect([small.tooFew, small.bins, small.meta.sampleCount]).toEqual([true, [], 49]);
    });
  }, 180_000);

  test("학교 표와 낙찰 업체 표는 많은 순이고 같은 기간·조건이다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const market = new AreaMarket(new DrizzleAreaMarketReader(drizzle({ client: api })), fixedClock(NOW));
      const input = { eligibilityAreaId: BIG, period: "12m" as const, conditions: none };
      const schools = areaOrganizationsV1ResponseSchema.parse(toAreaOrganizationsResponse(await Effect.runPromise(market.organizations(input))));
      // 같은 17건이면 최근 개찰 순이다(102는 7월 29번째, 101은 28번째 공고가 마지막).
      expect(schools.rows.map((row) => [row.organizationId, row.auctionCount, row.awardedCount, row.openCount])).toEqual([
        ["102", 17, 17, 0], ["101", 17, 17, 0], ["100", 16, 16, 0],
      ]);
      const winners = areaWinnersV1ResponseSchema.parse(toAreaWinnersResponse(await Effect.runPromise(market.winners(input))));
      expect(winners.rows.map((row) => [row.supplierPartyId, row.wonCount])).toEqual([["300", 25], ["301", 25]]);
      expect(winners.meta.sampleCount).toBe(50);
    });
  }, 180_000);

  test("전국은 시도마다 공고를 한 번씩 세고 검토된 도형 매핑만 싣는다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const market = new AreaMarket(new DrizzleAreaMarketReader(drizzle({ client: api })), fixedClock(NOW));
      const read = nationalAreasV1ResponseSchema.parse(toNationalAreasResponse(
        await Effect.runPromise(market.national({ period: "12m", conditions: none }))));
      const gyeongnam = read.sidos.find((sido) => sido.sido.code === "15000");
      // BIG 50 + SMALL 49 + MINE 2 — SIDO에도 열린 10건은 한 번만 센다.
      expect(gyeongnam).toMatchObject({ shapeKeys: ["south-gyeongsang"], auctionCount: 101, quartile: 1 });
      expect(gyeongnam?.whole?.auctionCount).toBe(10);
      expect(gyeongnam?.areas.map((area) => [area.area.code, area.auctionCount, area.aboveFloorPp.kind])).toEqual([
        ["15653", 50, "value"], ["15654", 49, "too-few"], ["15655", 2, "too-few"],
      ]);
      expect(read.sidos.find((sido) => sido.sido.code === "01000")).toMatchObject({ shapeKeys: [], auctionCount: 0, quartile: null, areas: [] });
      expect(read.meta.sampleCount).toBe(101);
      // 낙찰 숫자는 요청한 쪽에만 싣는다 — 옛 web이 모르는 key를 받지 않는다.
      expect(gyeongnam && "awarded" in gyeongnam).toBe(false);
      expect("awardedCount" in read).toBe(false);

      const awarded = nationalAreasV1ResponseSchema.parse(toNationalAreasResponse(
        await Effect.runPromise(market.national({ period: "12m", conditions: none })), true));
      const withAwarded = awarded.sidos.find((sido) => sido.sido.code === "15000");
      // MINE의 8104는 유찰이라 낙찰 공고에서 빠진다. 시도 낙찰 값 가운데는 공고 하나를 한 번만 넣어 100건이다.
      expect(withAwarded?.awarded).toMatchObject({ count: 100, quartile: 1, aboveFloorPp: { kind: "value", count: 100 } });
      expect(withAwarded?.areas.map((area) => [area.area.code, area.awardedCount])).toEqual([
        ["15653", 50], ["15654", 49], ["15655", 1],
      ]);
      expect(awarded.awardedCount).toBe(100);
    });
  }, 180_000);

  test("내 지역은 사업장의 지난 투찰 지역이고 내 성적은 같은 build에서 넣은 자리와 낙찰을 사업장마다 낸다", async () => {
    await areaDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "area-926", workspaceName: "지역 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const businessId = registered.business.registeredBusinessId.toString();
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const mine = new MyAreaMarket(
        snapshot, new DrizzleRegisteredBusinessReader(), new DrizzleBusinessAreaReader(database as unknown as AccountDatabase),
        new DrizzleAreaMarketReader(database), fixedClock(NOW),
      );

      const overview = myAreasOverviewV1ResponseSchema.parse(toMyAreasOverviewResponse(
        await Effect.runPromise(mine.overview({ workspaceId: workspace.workspaceId, period: "12m" }))));
      expect(overview.businesses).toEqual([{ businessId, areaSource: "past-bids" }]);
      expect(overview.areas.map((area) => [area.reference.area.code, area.auctionCount, area.aboveFloorPp, area.businessIds])).toEqual([
        ["15655", 2, { kind: "too-few", count: 1 }, [businessId]],
      ]);
      expect(overview.meta.lineage.buildId).toBe("926");

      const record = myAreaRecordV1ResponseSchema.parse(toMyAreaRecordResponse(await Effect.runPromise(mine.record({
        workspaceId: workspace.workspaceId, eligibilityAreaId: MINE, period: "12m", conditions: none,
      }))));
      expect(record.rows).toEqual([{
        businessId, enteredCount: 2, wonCount: 1, bids: [
          { auctionId: "8106", openedAt: "2026-09-10T05:00:00Z", aboveFloorPp: { value: "0.9910", unit: "percentage-points" }, won: true },
          { auctionId: "8104", openedAt: "2026-09-08T05:00:00Z", aboveFloorPp: null, won: false },
        ],
      }]);
      expect(record.meta.sampleCount).toBe(2);
    });
  }, 180_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await areaDatabase.expectOwnedContainersCleanedUp();
  });
});
