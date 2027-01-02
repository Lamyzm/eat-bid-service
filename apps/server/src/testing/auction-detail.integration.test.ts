// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 참가제한지역과 지역 회차 mart build 하나를 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 이 지역 낙찰 점이 build 기준 날짜로 기간을 자르고 조건 칸마다 바꾸면 남는 건수를 같은 build에서 세는지,
// 공고 상세 결과가 장부와 같은 회차 사실을 읽되 개찰 뒤 20분 전에는 싣지 않는지(#931), 넣지 않은 사업장에도 마감 전에 마지막으로 본 값을 싣는지(#1617).
import { describe, expect, test } from "bun:test";
import { awardPointsV1ResponseSchema, myAuctionOutcomeV1ResponseSchema } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, krw, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { GetMyAuctionOutcome } from "../modules/procurement/application/auction-outcome";
import { AwardPointsAreaNotFound, ListAreaAwardPoints } from "../modules/procurement/application/award-points";
import type { BidDisplayEntry } from "../modules/procurement/application/bid-display-ledger";
import { DecideBeforeOpeningValues } from "../modules/procurement/auction-detail/application/before-opening-values";
import { DrizzleBeforeOpeningFactReader } from "../modules/procurement/auction-detail/infrastructure/drizzle/drizzle-before-opening-fact-reader";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleAuctionReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleAuctionRosterReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-roster-reader";
import { DrizzleAwardPointsReader } from "../modules/procurement/infrastructure/drizzle/drizzle-award-points-reader";
import { DrizzleBidDisplayLedger, type BidDisplayLedgerDatabase } from "../modules/procurement/infrastructure/drizzle/drizzle-bid-display-ledger";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleMyAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-my-auction-ledger-reader";
import { toMyAuctionOutcomeResponse } from "../modules/procurement/presentation/http/auction-detail.presenter";
import { toAwardPointsResponse } from "../modules/procurement/presentation/http/award-points.presenter";
import { ReceivedValues } from "../modules/procurement/shared/value-split/application/received-values";
import { DrizzleTicketStore } from "../modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-ticket-store";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, myBusinessNumber, seedOwnBid } from "../../fixtures/own-bid.fixture";

const AREA = 7651n;
const OTHER_AREA = 7652n;

const openedSeed = `
  update mart.org_round_summary
     set opened_at = '2026-09-05T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary
     set opened_at = '2026-09-06T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
  update core.auction_revision set deadline_at = '2026-09-06T04:00:00Z' where auction_attempt_id = 8102;
`;

/**
 * 지역 회차 mart build 하나다. 기준 시각은 2026-12-14 12:00 KST라 12달은 2025-12-15~2026-12-14, 6달은 2026-06-15~2026-12-14다.
 * 기준 값은 하한 90%, 기초금액 1천만 원(0.5배~2배 = 5백만~2천만)이다.
 * - 9001 12-01 90% 1천만 / 9002 03-01 90% 3천만 / 9003 11-01 88% 1천만 / 9005 2025-12-15 00:00 KST 90% 1천만 — 12달 안 낙찰
 * - 9004 2025-12-14 23:59:59 KST — 12달 경계 하루 앞이라 빠진다
 * - 9006 유찰, 9007 다른 지역 — 빠진다
 */
const awardSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7650, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value values (${AREA}, 7650, '15653'), (${OTHER_AREA}, 7650, '15000');
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('00000000-0000-4000-9000-000000000931', 'eat-931', 'release-931', 'planned', '2026-12-14T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (931, 'eligibility_round', '00000000-0000-4000-9000-000000000931', 'eligibility-round-1', '${"a".repeat(40)}',
    'eat:eligibility-area', 'building', '2026-12-14T03:00:00Z', '2026-12-14T03:00:00Z');
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, floor_rate, base_amount, currency,
     result, awarded_bid_rate, above_floor_pp, joint_area, whole_sido)
  values
    (931, 9001, ${AREA}, '2026-12-01T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.5000, 0.5000, false, false),
    (931, 9002, ${AREA}, '2026-03-01T02:00:00Z', 41, 90.000, 30000000.00, 'KRW', 'awarded', 90.1000, 0.1000, false, false),
    (931, 9003, ${AREA}, '2026-11-01T02:00:00Z', 43, 88.000, 10000000.00, 'KRW', 'awarded', 88.2000, 0.2000, false, false),
    (931, 9004, ${AREA}, '2025-12-14T14:59:59Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.3000, 0.3000, false, false),
    (931, 9005, ${AREA}, '2025-12-14T15:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 89.9000, -0.1000, false, false),
    (931, 9006, ${AREA}, '2026-12-02T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'not-awarded', null, null, false, false),
    (931, 9007, ${OTHER_AREA}, '2026-12-03T02:00:00Z', 41, 90.000, 10000000.00, 'KRW', 'awarded', 90.4000, 0.4000, false, false);
  update mart.build set status = 'verified', computed_at = '2026-12-14T03:05:00Z', row_count = 7 where build_id = 931;
  update mart.build set status = 'active', activated_at = '2026-12-14T03:06:00Z' where build_id = 931;
`;

const detailDatabase = disposableDatabase({
  task: "issue931-auction-detail",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(openedSeed); } });
    await owner.unsafe(awardSeed);
  },
});

describe("공고 상세 PostgreSQL 읽기(#931)", () => {
  test("이 지역 낙찰 점은 build 기준 날짜로 기간을 자르고 조건 칸마다 바꾸면 남는 건수(ifToggled)를 같은 build에서 센다", async () => {
    await detailDatabase.withDatabase(async ({ api }) => {
      const useCase = new ListAreaAwardPoints(new DrizzleAwardPointsReader(drizzle({ client: api })));
      const read = (input: { period?: "12m" | "6m"; off?: readonly ("floor-rate" | "base-amount")[]; area?: bigint }) =>
        Effect.runPromise(useCase.execute({
          eligibilityAreaId: input.area ?? AREA,
          period: input.period ?? "12m",
          floorRate: bidRate(canonicalDecimal("90.000", 3)),
          baseAmountNear: krw(canonicalDecimal("10000000.00", 2)),
          off: new Set(input.off ?? []),
        }));

      const response = awardPointsV1ResponseSchema.parse(toAwardPointsResponse(await read({ off: ["base-amount"] })));
      expect(response.points.map((point) => [point.auctionId, point.aboveFloorPp.value])).toEqual([
        ["9001", "0.5000"], ["9002", "0.1000"], ["9005", "-0.1000"],
      ]);
      expect(response.facets).toEqual({
        periods: [{ period: "12m", count: 3 }, { period: "6m", count: 1 }],
        floorRate: { value: { value: "90.000", unit: "percentage-points" }, applied: true, ifToggled: 4 },
        baseAmount: {
          min: { amount: "5000000.00", currency: "KRW" },
          max: { amount: "20000000.00", currency: "KRW" },
          applied: false,
          ifToggled: 2,
        },
      });
      expect(response.meta.period).toEqual({ period: "12m", fromKst: "2025-12-15", throughKst: "2026-12-14" });
      expect(response.meta.sampleCount).toBe(3);
      expect(response.meta.lineage.buildId).toBe("931");

      const recent = awardPointsV1ResponseSchema.parse(toAwardPointsResponse(await read({ period: "6m" })));
      expect(recent.points.map((point) => point.auctionId)).toEqual(["9001"]);
      expect(recent.meta.period).toEqual({ period: "6m", fromKst: "2026-06-15", throughKst: "2026-12-14" });
      expect(recent.facets.floorRate?.ifToggled).toBe(2);

      const missing = await Effect.runPromise(Effect.flip(useCase.execute({
        eligibilityAreaId: 7601n, period: "12m", floorRate: null, baseAmountNear: null, off: new Set(),
      })));
      expect(missing).toBeInstanceOf(AwardPointsAreaNotFound);
    });
  }, 180_000);

  test("공고 상세 결과는 개찰 뒤 20분 전에는 명단이 있어도 싣지 않고, 그 뒤에는 장부와 같은 회차 사실에 순위를 더해 싣는다", async () => {
    await detailDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "detail-931", workspaceName: "공고 상세 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const read = (auctionAttemptId: bigint, now: string) => Effect.runPromise(new GetMyAuctionOutcome(
        snapshot,
        new DrizzleRegisteredBusinessReader(),
        new DrizzleAuctionReader(database),
        new DrizzleAuctionLedgerReader(),
        new DrizzleMyAuctionLedgerReader(),
        new DrizzleAuctionRosterReader(database),
        new DrizzleLearnedPickReader(database),
        fixedClock(Temporal.Instant.from(now)),
        // 개찰 전 칸은 묻지 않는다. 그 칸의 읽기는 `before-opening-fact.integration.test.ts`가 맡는다.
        { decide: async () => { throw new Error("개찰 전 칸을 묻지 않았다"); }, servedBeforeClose: async () => new Map() },
      ).execute({ workspaceId: workspace.workspaceId, auctionAttemptId }));

      const early = await read(8101n, "2026-09-05T05:19:00Z");
      expect(early.state).toBe("roster-pending");

      const opened = myAuctionOutcomeV1ResponseSchema.parse(toMyAuctionOutcomeResponse(await read(8101n, "2026-09-05T05:20:00Z")));
      if (opened.state !== "opened") throw new Error("개찰 결과여야 한다");
      expect(opened.meta.roundSummaryBuildId).toBe(ACTIVE_BUILD_ID.toString());
      expect(opened.rows).toHaveLength(1);
      // 결과 말·넣은 값은 결과 화면 장부와 같은 회차 사실이다(요약이 고정한 9101 명단의 내 두 줄 중 최저).
      expect(opened.rows[0]).toMatchObject({ businessId: registered.business.registeredBusinessId.toString(), result: "below-floor", gapPp: null });
      expect(opened.bidderCount).toBe(3);
      // 순위는 최신 개정본 9111 명단(1줄)에서만 읽을 수 있고 요약이 고정한 9101 명단(3줄)과 달라 모름이다 — 다른 명단의 순위를 붙이지 않는다.
      expect(opened.rows[0]!.rank).toBeNull();
      // 이용권이 없는 계정이라 eatbid 값 칸은 이용권 밖이고 같은지를 견주지 않는다.
      expect([opened.rows[0]!.shownValue, opened.rows[0]!.sameAsShown]).toEqual([{ state: "none", reason: "outside-pass" }, null]);

      // 8102는 내 업체가 넣지 않은 공고다. 명단을 관측했으니 안 넣음이고 순위·차는 없다.
      const skipped = await read(8102n, "2026-09-06T06:00:00Z");
      if (skipped.state !== "opened") throw new Error("개찰 결과여야 한다");
      expect(skipped.outcome.state).toBe("failed");
      expect(skipped.rows.map((row) => [row.result, row.rank, row.gapPp])).toEqual([["not-bid", null, null]]);

      expect((await read(8101n, "2026-09-05T04:59:00Z")).state).toBe("not-opened");
    });
  }, 180_000);

  test("넣지 않은 공고에도 이 계정이 마감 전에 마지막으로 본 값을 싣고, 마감 뒤 기록과 다른 계정이 본 값은 쓰지 않는다(#1617)", async () => {
    await detailDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const ledger = new DrizzleBidDisplayLedger(database as unknown as BidDisplayLedgerDatabase);
      const join = async (subject: string) => {
        const { workspace, principalId } = await account.initializeAccount({ subject, workspaceName: subject });
        const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
        if (registered.kind !== "registered" || registered.business.supplier.kind !== "linked") throw new Error("픽스처 사업장 등록이 실패했다");
        await owner`
          insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
          values (${workspace.workspaceId}, '2026-09-01T00:00:00Z', '2027-01-01T00:00:00Z', 'pilot', now())`;
        return { workspaceId: workspace.workspaceId, supplierPartyId: registered.business.supplier.supplierPartyId };
      };
      const mine = await join("received-1617");
      const other = await join("received-1617-other");
      const see = ({ workspaceId, supplierPartyId }: typeof mine, rate: string, servedAt: string) => ledger.record({
        workspaceId,
        servedAt: Temporal.Instant.from(servedAt),
        entries: [{
          auctionAttemptId: 8102n, supplierPartyId, method: "learned", methodVersion: "learned-test",
          floorRate: bidRate(canonicalDecimal("88.000", 3)), baseRelativeRates: [baseRelativeBidRate(canonicalDecimal(rate, 4))],
          singleBaseRelativeRate: null, basisPeriod: null, basisObservedThrough: null, basisCount: null,
        } satisfies BidDisplayEntry],
      });
      // 마감은 04시다. 두 번 본 값이 다르면 나중 값이고, 마감 뒤에 처음 본 값은 받은 값이 아니다.
      await see(mine, "88.1000", "2026-09-06T01:00:00Z");
      await see(mine, "88.2000", "2026-09-06T03:00:00Z");
      await see(mine, "88.4000", "2026-09-06T04:30:00Z");
      await see(other, "88.3000", "2026-09-06T03:30:00Z");

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const unused = async () => { throw new Error("본 값이 장부에 있으면 다시 고르지 않는다"); };
      const beforeOpening = new DecideBeforeOpeningValues(
        { listOpen: unused } as unknown as ConstructorParameters<typeof DecideBeforeOpeningValues>[0],
        { compute: unused },
        new DrizzleBeforeOpeningFactReader(database),
        ledger,
        new ReceivedValues({ snapshot, businesses: new DrizzleRegisteredBusinessReader(), tickets: new DrizzleTicketStore() }),
      );
      const shownIn = async (workspaceId: bigint) => {
        const record = await Effect.runPromise(new GetMyAuctionOutcome(
          snapshot,
          new DrizzleRegisteredBusinessReader(),
          new DrizzleAuctionReader(database),
          new DrizzleAuctionLedgerReader(),
          new DrizzleMyAuctionLedgerReader(),
          new DrizzleAuctionRosterReader(database),
          new DrizzleLearnedPickReader(database),
          fixedClock(Temporal.Instant.from("2026-09-06T06:00:00Z")),
          beforeOpening,
        ).execute({ workspaceId, auctionAttemptId: 8102n }));
        const response = myAuctionOutcomeV1ResponseSchema.parse(toMyAuctionOutcomeResponse(record));
        if (response.state !== "opened") throw new Error("개찰 결과여야 한다");
        return response.rows.map((row) => [row.result, row.shownValue.state === "value" ? [row.shownValue.value.rate.value, row.shownValue.value.amount.amount, row.shownValue.modelVersion] : row.shownValue.reason]);
      };
      expect(await shownIn(mine.workspaceId)).toEqual([["not-bid", ["88.2000", "441000.00", "learned-test"]]]);
      expect(await shownIn(other.workspaceId)).toEqual([["not-bid", ["88.3000", "441500.00", "learned-test"]]]);
    });
  }, 180_000);

  test("임시 PostgreSQL 컨테이너를 남기지 않는다", async () => {
    await detailDatabase.expectOwnedContainersCleanedUp();
  });
});
