// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 기관 41 회차 위에 개찰 시각·예정가격·하한율, 품목 다리, 업체 회차 mart build를
// 얹어 공고 상세 학교 칸 셋(#1245) — 학교 지난 회차와 명단 점, 여러 공고 명단, 자주 넣는 업체의 품목·하한 나눔 — 의 SQL을 운영 최소 권한 역할로 확인한다.
import { describe, expect, test } from "bun:test";
import {
  auctionRostersV1ResponseSchema,
  organizationBiddersV1ResponseSchema,
  organizationRoundsV1ResponseSchema,
} from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { ListAuctionRosters } from "../../auction-roster/application/list-auction-rosters";
import { DrizzleAuctionRosterBundleReader } from "../../auction-roster/infrastructure/drizzle/drizzle-auction-roster-bundle-reader";
import { toAuctionRostersResponse } from "../../auction-roster/presentation/http/auction-rosters.presenter";
import { GetOrganizationDetail } from "../../application/organization-detail";
import { DrizzleOrganizationDetailReader } from "../../infrastructure/drizzle/drizzle-organization-detail-reader";
import { toOrganizationBiddersResponse } from "../../presentation/http/organization-detail.presenter";
import { ListOrganizationRounds, type ListOrganizationRoundsInput } from "../application/list-organization-rounds";
import { DrizzleOrganizationRoundReader } from "../infrastructure/drizzle/drizzle-organization-round-reader";
import { toOrganizationRoundsResponse } from "../presentation/http/organization-rounds.presenter";
import { disposableDatabase } from "../../../../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../../../../fixtures/own-bid.fixture";

/** 지금은 2026-12-15 12:00 KST다. 지난 24달은 2025-01~2026-12, 지난 12달은 2026-01~2026-12(KST 달)이다. */
const NOW = Temporal.Instant.from("2026-12-15T03:00:00Z");

/**
 * 기관 41 회차의 개찰 시각·금액·하한율이다. 명단 금액은 투찰률과 맞되 몇 원 더 많다 — 투찰률은 소수 셋째에서 버린 값이라
 * 금액을 나눈 %와 투찰률을 옮긴 %가 다르다. 101.975 줄만 금액을 모른다.
 * - 8101: 11-20 개찰, 하한 88%. 명단 셋(투찰률 89.002·101.975·89.001)이 모두 하한 위라 하한 위 최저 89.001의 업체 7701이 낙찰이다.
 * - 8102: 10-20 개찰, 하한 90%. 명단 둘(89.002·89.003)이 모두 하한 아래라 유찰이다.
 * - 8104: 09-08 개찰, 예정가격 모름. 명단은 있지만 %로 옮길 수 없어 점이 null이다.
 * - 8103: 2025-03 개찰이라 24달 안·12달 밖이다. 명단을 관측하지 못해 판정 불가다.
 * - 8105: 지금보다 10분 전에 개찰했다 — 명단 공개 전(개찰 + 20분)이라 어디에도 싣지 않는다.
 * 품목: 8101 육류, 8102 육류·농산물, 8103 농산물, 8104 품목 모름.
 */
const roundSeed = `
  update mart.org_round_summary set opened_at = '2026-11-20T02:00:00Z', floor_rate = 88.000, base_amount = 1000000.00, planned_amount = 1000000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update core.bid_submission set opened_at = '2026-11-20T02:00:00Z' where auction_revision_id = 9101;
  update mart.org_round_summary set opened_at = '2026-10-20T02:00:00Z', base_amount = 1000000.00, planned_amount = 1000000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
  update core.bid_submission set opened_at = '2026-10-20T02:00:00Z' where auction_revision_id = 9102;
  update core.bid_submission set effective_amount = 890017.00 where auction_revision_id = 9101 and bid_rate = 89.001;
  update core.bid_submission set effective_amount = 890027.00 where auction_revision_id in (9101, 9102) and bid_rate = 89.002;
  update core.bid_submission set effective_amount = 890037.00 where auction_revision_id = 9102 and bid_rate = 89.003;
  update mart.org_round_summary set opened_at = '2026-09-08T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8104;
  update mart.org_round_summary set opened_at = '2025-03-03T02:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8103;
  update mart.org_round_summary set opened_at = '2026-12-15T02:50:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8105;
  update core.bid_submission set opened_at = '2026-12-15T02:50:00Z' where auction_revision_id = 9105;
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7690, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (7691, 7690, '육류'), (7692, 7690, '농산물');
  insert into mart.org_round_summary_item (build_id, auction_attempt_id, item_code_value_id)
  values (${ACTIVE_BUILD_ID}, 8101, 7691), (${ACTIVE_BUILD_ID}, 8102, 7691), (${ACTIVE_BUILD_ID}, 8102, 7692),
    (${ACTIVE_BUILD_ID}, 8103, 7692);
`;

/**
 * 업체 회차 mart다. 7702는 8101 하한 위·8102 유찰(기초금액 대비 89.002가 하한 90 아래)·8104 유찰(값 모름), 7701은 8101 낙찰·8104 유찰(값 모름),
 * 7703은 2025-03의 8103(판정 불가)만이다.
 */
const firmSeed = `
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000001245', 'eat-1245', 'release-1245', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1245, 'firm_round_entry', '00000000-0000-4000-9000-000000001245', 'firm-round-1', '${"b".repeat(40)}', null, 'building',
    '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, roster_size, submission_count, result, winner_supplier_party_id,
     bid_base_rate, day_floor_bid_rate)
  values
    (1245, 7702, '2026-11-20T02:00:00Z', 8101, ${TARGET_ORGANIZATION_ID}, 3, 1, 'above-floor', 7701, 89.0020, 88.0000),
    (1245, 7702, '2026-10-20T02:00:00Z', 8102, ${TARGET_ORGANIZATION_ID}, 2, 2, 'not-awarded', null, 89.0020, 90.0000),
    (1245, 7702, '2026-09-08T05:00:00Z', 8104, ${TARGET_ORGANIZATION_ID}, 2, 1, 'not-awarded', null, null, null),
    (1245, 7701, '2026-11-20T02:00:00Z', 8101, ${TARGET_ORGANIZATION_ID}, 3, 2, 'awarded', 7701, 89.0010, 88.0000),
    (1245, 7701, '2026-09-08T05:00:00Z', 8104, ${TARGET_ORGANIZATION_ID}, 2, 1, 'not-awarded', null, null, null),
    (1245, 7703, '2025-03-03T02:00:00Z', 8103, ${TARGET_ORGANIZATION_ID}, 1, 1, 'unknown', 7701, null, null);
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 6 where build_id = 1245;
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id = 1245;
`;

const schoolDatabase = disposableDatabase({
  task: "1245-school-rounds",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(roundSeed); } });
    await owner.unsafe(firmSeed);
  },
});

const input = (overrides: Partial<ListOrganizationRoundsInput> = {}): ListOrganizationRoundsInput => ({
  organizationId: TARGET_ORGANIZATION_ID,
  months: 24,
  itemFilter: { kind: "all" },
  floorRate: null,
  before: null,
  around: null,
  pointsLimit: 0,
  ...overrides,
});

describe("공고 상세 학교 칸 PostgreSQL 읽기(#1245)", () => {
  test("학교 지난 회차는 장부와 같은 판정으로 결과·하한·낙찰 업체를 매기고 명단 공개 전 회차와 창 밖 회차를 빼며 최근 회차의 점을 싣는다", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const rounds = new ListOrganizationRounds(new DrizzleOrganizationRoundReader(drizzle({ client: api })), fixedClock(NOW));
      const read = async (overrides: Partial<ListOrganizationRoundsInput>, belowFloor = false) =>
        organizationRoundsV1ResponseSchema.parse(toOrganizationRoundsResponse(await Effect.runPromise(rounds.execute(input(overrides))), { collected: false, belowFloor }));

      const all = await read({ pointsLimit: 2 });
      // 개찰 늦은 순이다. 8105는 10분 전 개찰이라 명단 공개 전이고, 개찰 시각이 없는 회차도 빠진다.
      expect(all.rounds.map((round) => round.auctionId)).toEqual(["8101", "8102", "8104", "8103"]);
      expect(all.meta.sampleCount).toBe(4);
      expect(all.meta.window.openedBefore).toBe("2026-12-15T02:40:00Z");
      const [awarded, failed, unknownPlanned, unobserved] = all.rounds;
      expect(awarded).toMatchObject({
        items: ["육류"],
        floor: { rate: { value: "88.0000" }, amount: { amount: "880000.00" } },
        outcome: { state: "awarded", winning: { rate: { value: "89.0017" }, amount: { amount: "890017.00" } } },
        winner: { supplierPartyId: "7701" },
        bidderCount: 3,
      });
      // 점은 명단 줄마다 적힌 금액의 기초금액 대비 %다. 금액을 모르는 101.975 줄만 투찰률을 옮긴다. 최근 둘에만 싣는다.
      expect(awarded!.points?.map((point) => [point.supplierPartyId, point.rate.value])).toEqual([
        ["7702", "89.0027"], ["7701", "101.9750"], ["7701", "89.0017"],
      ]);
      expect(failed).toMatchObject({ items: ["육류", "농산물"], outcome: { state: "failed" }, winner: null });
      expect(failed!.points).toHaveLength(2);
      // 하한미달 판정은 물었을 때만 점마다 싣는다. 옛 화면은 모르는 칸이 오면 응답을 버린다.
      for (const point of failed!.points ?? []) expect(Object.keys(point).sort()).toEqual(["rate", "supplierPartyId"]);
      const judged = await read({ pointsLimit: 2 }, true);
      expect(judged.rounds.slice(0, 2).map((round) => round.points?.map((point) => point.belowFloor))).toEqual([[false, false, false], [true, true]]);
      expect(unknownPlanned).toMatchObject({ items: [], floor: null });
      expect(unknownPlanned!.points).toBeUndefined();
      expect(unobserved).toMatchObject({ outcome: { state: "undetermined" }, bidderCount: 0 });
      // 품목 칸은 품목 거름을 뺀 수다. 8104는 품목 모름이다.
      expect(all.facets.items.filter((entry) => entry.count > 0)).toEqual([{ item: "육류", count: 2 }, { item: "농산물", count: 2 }]);
      expect(all.facets.itemUnobserved).toBe(1);

      // 12달이면 2025-03의 8103이 빠지고, `before`는 이 공고와 그 뒤 회차를 뺀다(개찰 전 공고 상세).
      expect((await read({ months: 12 })).rounds.map((round) => round.auctionId)).toEqual(["8101", "8102", "8104"]);
      expect((await read({ before: Temporal.Instant.from("2026-11-01T00:00:00Z") })).rounds.map((round) => round.auctionId))
        .toEqual(["8102", "8104", "8103"]);
      // 품목·하한율 거름: 농산물은 8102·8103, 품목 모름만은 8104, 하한 88%는 8101이다.
      const vegetables = await read({ itemFilter: { kind: "atoms", atoms: ["농산물"], unknown: false } });
      expect(vegetables.rounds.map((round) => round.auctionId)).toEqual(["8102", "8103"]);
      expect(vegetables.facets.items.find((entry) => entry.item === "육류")?.count).toBe(2);
      expect((await read({ itemFilter: { kind: "unknown" } })).rounds.map((round) => round.auctionId)).toEqual(["8104"]);
      expect((await read({ floorRate: "88.000" })).rounds.map((round) => round.auctionId)).toEqual(["8101"]);
    });
  }, 180_000);

  test("한 시각의 앞뒤로 읽으면 두 해 전 회차가 오고, 점과 상한은 그 시각에 가까운 회차부터 고른다(#1610)", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const reader = new DrizzleOrganizationRoundReader(drizzle({ client: api }));
      const rounds = new ListOrganizationRounds(reader, fixedClock(NOW));
      const read = async (overrides: Partial<ListOrganizationRoundsInput>) =>
        organizationRoundsV1ResponseSchema.parse(toOrganizationRoundsResponse(await Effect.runPromise(rounds.execute(input(overrides))), { collected: false }));

      // 2025-03은 지난 12달 밖이라 그냥 읽으면 없다. 그 시각의 앞뒤 12달에는 있다.
      const old = await read({ months: 12, around: Temporal.Instant.from("2025-03-03T02:00:00Z") });
      expect(old.rounds.map((round) => round.auctionId)).toEqual(["8103"]);
      expect(old.meta.window).toEqual({ openedFrom: "2024-08-31T15:00:00Z", openedBefore: "2025-08-31T15:00:00Z" });

      // 최근 시각이면 회차와 기간은 그대로고 점만 그 시각에 가까운 둘(8104, 8102)에 실린다. 줄은 여전히 개찰 늦은 순이다.
      const recent = await read({ around: Temporal.Instant.from("2026-09-08T05:00:00Z"), pointsLimit: 2 });
      expect(recent.rounds.map((round) => [round.auctionId, round.points === undefined])).toEqual([
        ["8101", true], ["8102", false], ["8104", false], ["8103", true],
      ]);
      expect(recent.meta.window).toEqual((await read({})).meta.window);

      // 상한이 회차보다 적으면 그 시각에 가까운 회차가 남고 전체 수는 그대로다.
      const cut = await reader.readRounds({
        organizationId: TARGET_ORGANIZATION_ID,
        openedFrom: Temporal.Instant.from("2025-01-01T00:00:00Z"),
        openedBefore: Temporal.Instant.from("2026-12-15T02:40:00Z"),
        itemFilter: { kind: "all" },
        floorRate: null,
        around: Temporal.Instant.from("2025-03-03T02:00:00Z"),
        limit: 2,
        pointsLimit: 0,
      });
      expect(cut?.rounds.map((round) => round.fact.auctionAttemptId)).toEqual([8104n, 8103n]);
      expect(cut?.sampleCount).toBe(4);
    });
  }, 180_000);

  test("여러 공고 명단은 물은 순서·한 번씩이고 명단 공개 전은 대기, 회차 요약에 없는 공고는 없음이다", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const rosters = new ListAuctionRosters(new DrizzleAuctionRosterBundleReader(drizzle({ client: api })), fixedClock(NOW));
      const record = await Effect.runPromise(rosters.execute([8101n, 8105n, 999_999n, 8101n]));
      const response = auctionRostersV1ResponseSchema.parse(toAuctionRostersResponse(record, { belowFloor: false }));
      expect(response.rosters.map((roster) => [roster.auctionId, roster.state])).toEqual([["8101", "observed"], ["8105", "pending"], ["999999", "not-found"]]);
      const [observed] = response.rosters;
      if (observed?.state !== "observed") throw new Error("8101은 명단이 있어야 한다");
      expect(observed.rows.map((row) => [row.supplierPartyId, row.rate?.value ?? null, row.amount?.amount ?? null, row.rank])).toEqual([
        ["7702", "89.0027", "890027.00", 1],
        ["7701", "101.9750", null, null],
        ["7701", "89.0017", "890017.00", 2],
      ]);
      for (const row of observed.rows) expect(Object.keys(row)).not.toContain("belowFloor");
      // 8102는 하한 90%에 89.00%대만 들어온 공고다. 하한미달 판정은 물었을 때만 싣는다.
      const judged = toAuctionRostersResponse(await Effect.runPromise(rosters.execute([8101n, 8102n])), { belowFloor: true });
      expect(auctionRostersV1ResponseSchema.parse(judged).rosters.map((roster) => roster.state === "observed" ? roster.rows.map((row) => row.belowFloor) : []))
        .toEqual([[false, false, false], [true, true]]);
      expect(response.meta.roundSummaryBuild.buildId).toBe(ACTIVE_BUILD_ID.toString());
    });
  }, 180_000);

  test("자주 넣는 업체는 기간·품목으로 거르고 하한 이상·미달·판정 불가 수를 물었을 때만 싣는다", async () => {
    await schoolDatabase.withDatabase(async ({ api }) => {
      const detail = new GetOrganizationDetail(new DrizzleOrganizationDetailReader(drizzle({ client: api })), fixedClock(NOW));
      const plain = organizationBiddersV1ResponseSchema.parse(toOrganizationBiddersResponse(await Effect.runPromise(detail.bidders(TARGET_ORGANIZATION_ID)), { collected: false }));
      // 옛 꼴 그대로다 — 지난 12달이라 2025-03의 7703이 없고 줄에 하한 나눔 칸·meta에 품목 칸이 없다.
      expect(plain.bidders.map((row) => [row.supplierPartyId, row.bidCount, row.wonCount])).toEqual([["7702", 3, 0], ["7701", 2, 1]]);
      for (const row of plain.bidders) expect(Object.keys(row).sort()).toEqual(["bidCount", "name", "supplierPartyId", "wonCount"]);
      expect(Object.keys(plain.meta)).not.toContain("items");

      const split = organizationBiddersV1ResponseSchema.parse(toOrganizationBiddersResponse(await Effect.runPromise(detail.bidders(TARGET_ORGANIZATION_ID, {
        months: 24, itemFilter: { kind: "all" }, floorSplit: true,
      })), { collected: false }));
      // 낙찰 결정을 관측하지 못한 유찰 8102의 7702 투찰은 기초금액 대비 값으로 하한 미달이다. 값을 모르는 8104·8103만 가를 수 없다.
      expect(split.bidders.map((row) => [row.supplierPartyId, row.aboveFloorCount, row.belowFloorCount, row.undeterminedCount])).toEqual([
        ["7702", 1, 1, 1], ["7701", 1, 0, 1], ["7703", 0, 0, 1],
      ]);
      expect(Object.keys(split.meta)).not.toContain("roundSummaryBuild");
      for (const row of split.bidders) expect((row.aboveFloorCount ?? 0) + (row.belowFloorCount ?? 0) + (row.undeterminedCount ?? 0)).toBe(row.bidCount);

      const vegetables = organizationBiddersV1ResponseSchema.parse(toOrganizationBiddersResponse(await Effect.runPromise(detail.bidders(TARGET_ORGANIZATION_ID, {
        months: 24, itemFilter: { kind: "atoms", atoms: ["농산물"], unknown: false }, floorSplit: false,
      })), { collected: false }));
      // 농산물 회차(8102·8103)만 센다 — 원자가 둘인 8102도 잡힌다.
      expect(vegetables.bidders.map((row) => [row.supplierPartyId, row.bidCount])).toEqual([["7702", 1], ["7703", 1]]);
      // 품목을 가른 회차 요약 build 계보를 함께 싣는다 — 두 mart가 다른 때 만들어져도 응답을 재현한다.
      expect(vegetables.meta).toMatchObject({ items: ["농산물"], roundSummaryBuild: { buildId: ACTIVE_BUILD_ID.toString() } });
    });
  }, 180_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await schoolDatabase.expectOwnedContainersCleanedUp();
  });
});
