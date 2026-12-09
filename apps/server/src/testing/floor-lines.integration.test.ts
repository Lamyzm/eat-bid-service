// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 명단 사슬(build 601) 위에 공고지역 코드와 예정가격만 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 개찰 시각으로 나뉜 명단 표를 회차의 개찰 시각으로 거르는 조인, 업체마다 가장 낮은 값 하나로
// 세우는 사다리, 하한 미만·자리표시자 값 거르기, 그리고 API 역할 권한으로 core 명단과 라벨을 읽을 수 있는지다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import type postgres from "postgres";

import type { FloorLineWindow } from "../modules/procurement/application/floor-line-reader";
import { DrizzleMyFloorBidReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-floor-bid-reader";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { kstDate, kstDayAfter, kstDayStart } from "../modules/procurement/domain/kst-day";
import { DrizzleFloorLineReader } from "../modules/procurement/infrastructure/drizzle/drizzle-floor-line-reader";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { MY_SUPPLIER_PARTY_ID, seedOwnBid } from "../../fixtures/own-bid.fixture";

const SIDO = 4801n;
const SIGUNGU = 4802n;
const OTHER_SIGUNGU = 4803n;

/**
 * 8101(명단 셋)과 8102(명단 둘)를 같은 시군구에, 8106을 다른 시군구에 둔다. 기초금액 1,000,000원·예정가격 990,000원이라
 * 하한선은 기초금액의 89.1000%다. 8101 명단에서 하한(90.000) 위는 101.975 하나뿐이고, 8102는 모두 하한 아래다.
 */
async function placeRegions(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
    overriding system value
    values (4800, 'eat:auction-location-sido', 'eat', 'immutable', 'open'),
           (4810, 'eat:auction-location-sigungu', 'eat', 'immutable', 'open');
    insert into core.code_value (code_value_id, code_scheme_id, code)
    overriding system value values (${SIDO}, 4800, '48'), (${SIGUNGU}, 4810, '48250'), (${OTHER_SIGUNGU}, 4810, '48120');
    insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id)
    values (${SIDO}, '가상도', 'und', '2026-09-05T00:00:00Z', 6101),
           (${SIGUNGU}, '옛 이름', 'und', '2026-09-01T00:00:00Z', 6101),
           (${SIGUNGU}, '가상시', 'und', '2026-09-05T00:00:00Z', 6101);
    update mart.org_round_summary
       set opened_at = case auction_attempt_id when 8101 then '2026-09-05T05:00:00Z'::timestamptz
                                               when 8102 then '2026-09-06T05:00:00Z'::timestamptz
                                               else '2026-09-10T05:00:00Z'::timestamptz end,
           base_amount = 1000000.00, planned_amount = 990000.00,
           winner_supplier_party_id = case when auction_attempt_id = 8101 then 7701 else null end,
           region_sido_code_value_id = ${SIDO},
           region_sigungu_code_value_id = case when auction_attempt_id = 8106 then ${OTHER_SIGUNGU} else ${SIGUNGU} end
     where build_id = 601 and auction_attempt_id in (8101, 8102, 8106);
  `);
}

const floorLineDatabase = disposableDatabase({
  task: "eat354-floor-lines",
  migrationApplyCount: 1,
  seed: (owner) => seedOwnBid(owner, { beforeActivation: placeRegions }),
});

const window: FloorLineWindow = {
  from: kstDayStart(kstDate("2026-09-01")),
  before: kstDayAfter(kstDate("2026-09-30")),
  floorRateMilli: 90_000n,
};

describe("하한선 자리 PostgreSQL 조회", () => {
  test("API 역할로 시군구 하나의 하한선 점과 1~10등 사다리, 지역 목록을 읽는다", async () => {
    await floorLineDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleFloorLineReader(drizzle({ client: api }));

      const points = await reader.readPoints(window, SIGUNGU);
      // 예정가격이 있는 8101·8102만 점이다. 다른 시군구(8106)와 예정가격 없는 회차는 빠진다.
      expect(points.map((point) => point.attemptId)).toEqual([8101n, 8102n]);
      expect(points[0]!.floor).toBe<string>("89.1000");
      expect(points[0]!.baseAmount).toEqual<object>({ amount: "1000000.00", currency: "KRW" });
      expect(points[0]!.openedAt.toString()).toBe("2026-09-05T05:00:00Z");
      expect(points[0]!.organizationName).toBe("남산초");

      const ladders = await reader.readLadders(window, SIGUNGU);
      // 8101: 7701은 89.001(하한 아래)과 101.975를 냈고 하한 위 최저 하나만 센다. 7702의 89.002는 하한 아래다.
      // 101.975 × 990,000 ÷ 1,000,000 = 100.95525 → 소수 넷째 자리 반올림 100.9553.
      // 8102는 하한 위 투찰이 없어 사다리가 없다. 새 해석(9111)의 명단은 mart가 고정한 revision이 아니라 읽지 않는다.
      expect(ladders).toEqual<object[]>([{ attemptId: 8101n, validBidderCount: 1, lowest: ["100.9553"] }]);

      const regions = await reader.readRegions(window);
      const mine = regions.find((region) => region.sigunguCodeValueId === SIGUNGU);
      // 라벨은 가장 나중 관측이다.
      expect(mine).toEqual({ sidoCodeValueId: SIDO, sidoLabel: "가상도", sigunguCodeValueId: SIGUNGU, sigunguLabel: "가상시", pointCount: 2 });
      expect(regions.find((region) => region.sigunguCodeValueId === OTHER_SIGUNGU)?.pointCount).toBe(1);

      expect(await reader.regionLabel(SIGUNGU)).toBe("가상시");
      expect((await reader.activeLineage())?.buildId).toBe(601n);
    });
  }, 240_000);

  test("하한율이 다르거나 기간 밖이면 점이 없다", async () => {
    await floorLineDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleFloorLineReader(drizzle({ client: api }));
      expect(await reader.readPoints({ ...window, floorRateMilli: 88_000n }, SIGUNGU)).toEqual([]);
      // KST 9월 6일 하루만 보면 8102 하나다. 끝은 다음 날 0시 미만이다.
      const oneDay = { ...window, from: kstDayStart(kstDate("2026-09-06")), before: kstDayAfter(kstDate("2026-09-06")) };
      expect((await reader.readPoints(oneDay, SIGUNGU)).map((point) => point.attemptId)).toEqual([8102n]);
    });
  }, 240_000);

  test("내 사업자 투찰은 하한 미달과 하한 위 등수·낙찰을 나누고 회차의 명단 순서로 낸다", async () => {
    await floorLineDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const reader = new DrizzleMyFloorBidReader();
      const bids = await snapshot.run((handle) => reader.readBids(handle, {
        window,
        sigunguCodeValueId: SIGUNGU,
        supplierPartyIds: [MY_SUPPLIER_PARTY_ID, 7702n],
      }));
      // 8101 명단: 0번 7702 89.002(하한 아래), 1번 7701 101.975(하한 위, 낙찰 업체), 2번 7701 89.001(하한 아래).
      // 8102 명단: 7702의 89.002·89.003 모두 하한 아래. 투찰률 × 990,000 ÷ 1,000,000으로 기초금액 대비가 된다.
      expect(bids.map((bid) => [bid.attemptId, bid.supplierPartyId, bid.rate, bid.outcome])).toEqual<unknown[][]>([
        [8101n, 7702n, "88.1120", { kind: "below-floor" }],
        [8101n, 7701n, "100.9553", { kind: "valid", rank: 1, validBidderCount: 1, won: true }],
        [8101n, 7701n, "88.1110", { kind: "below-floor" }],
        [8102n, 7702n, "88.1120", { kind: "below-floor" }],
        [8102n, 7702n, "88.1130", { kind: "below-floor" }],
      ]);
      // 다른 워크스페이스 사업자를 묻지 않으면 그 투찰은 나오지 않는다.
      const onlyOther = await snapshot.run((handle) => reader.readBids(handle, { window, sigunguCodeValueId: SIGUNGU, supplierPartyIds: [7702n] }));
      expect(onlyOther.every((bid) => bid.supplierPartyId === 7702n)).toBe(true);
    });
  }, 240_000);

  test("내 사업자 투찰이 가장 많은 공고지역은 하한선 점과 같은 회차로 세고, 투찰이 없으면 없다", async () => {
    await floorLineDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const reader = new DrizzleMyFloorBidReader();
      const top = (supplierPartyIds: readonly bigint[], at: FloorLineWindow = window) =>
        snapshot.run((handle) => reader.readTopRegion(handle, { window: at, supplierPartyIds }));
      // 7701·7702는 같은 시군구의 8101·8102에 냈다. 한 회차에 둘이 내도 한 번으로 센다.
      expect(await top([MY_SUPPLIER_PARTY_ID, 7702n])).toEqual({
        sidoCodeValueId: SIDO,
        sidoLabel: "가상도",
        sigunguCodeValueId: SIGUNGU,
        sigunguLabel: "가상시",
        roundCount: 2,
      });
      expect((await top([MY_SUPPLIER_PARTY_ID]))?.roundCount).toBe(1);
      // 투찰이 없는 업체, 하한율이 다른 창, 사업자가 없는 경우는 지역이 없다.
      expect(await top([999_999n])).toBeNull();
      expect(await top([MY_SUPPLIER_PARTY_ID], { ...window, floorRateMilli: 88_000n })).toBeNull();
      expect(await top([])).toBeNull();
    });
  }, 240_000);

  test("검사가 만든 container를 남기지 않는다", async () => {
    await floorLineDatabase.expectOwnedContainersCleanedUp();
  });
});
