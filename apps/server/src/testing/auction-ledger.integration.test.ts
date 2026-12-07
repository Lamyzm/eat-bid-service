// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 개찰 사실과 학습 맞춤 값 build를 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 활성 회차 요약 위에서 하한 위 최저를 명단 투찰률로 가리는지, 사업장별(내 투찰에서 출발)과
// 기관별((build, 기관)에서 출발)이 같은 (공고, 사업장)에 같은 줄을 내는지, 켜짐 이력·학습 값을 API 역할로 읽는지.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { GetAuctionLedger, type AuctionLedgerScope } from "../modules/procurement/application/get-auction-ledger";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { DrizzleLearnedPickSwitchStore } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-switch-store";
import { toAuctionLedgerResponse } from "../modules/procurement/presentation/http/auction-ledger.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { auctionLedgerV1ResponseSchema } from "@eatbid/contracts";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";

const MODEL_BUILD = 701n;
const VALUE_BUILD = 712n;

/**
 * 8101(내 업체가 89.001·101.975 두 줄, 다른 업체 89.002)과 8102(다른 업체만 89.002·89.003)를 개찰한 회차로 바꾼다. 요약의 기초금액은
 * 500,000원, 예정가격은 990,000원이라 기초금액 대비 배율이 1.98이다 — 합성 값이며 환산 식을 가르기 쉽게 고른 값이다.
 */
const openedSeed = `
  update mart.org_round_summary
     set opened_at = '2026-09-05T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary
     set opened_at = '2026-09-06T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
`;

/** 2026-09 개찰 달 모형 하나와 그 위 값 build 하나를 활성으로 둔다. 학습 맞춤 통합 테스트와 같은 모양이다. */
const learnedSeed = `
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, status, as_of, started_at)
  overriding system value
  values (${MODEL_BUILD}, 'learned_pick_model', '00000000-0000-0000-0000-000000000401', 'learned-pick-1', '${"e".repeat(40)}',
      'building', '2026-09-04T00:00:00Z', '2026-09-04T00:00:00Z'),
    (${VALUE_BUILD}, 'learned_pick_value', '00000000-0000-0000-0000-000000000401', 'learned-pick-1', '${"e".repeat(40)}',
      'building', '2026-09-04T00:00:00Z', '2026-09-04T00:00:00Z');
  insert into mart.learned_pick_model
    (build_id, award_month_kst, weights, weights_format, model_sha256, trained_by,
     research_freeze_sha256, research_code_hash,
     train_from_month_kst, train_to_month_kst, validation_month_kst, validation_b0_ratio,
     lambda_value, chosen_step, train_unit_count, past_round_count,
     memory_window_months, memory_minimum_rounds, torch_version, torch_seed, numpy_seed)
  values (${MODEL_BUILD}, '2026-09-01', '\\x6e707a'::bytea, 'npz-v1',
      '207040fa141238a4f7268fe56968eb205c799bd18b71ff34169713e15f1a00c2', 'research-freeze',
      '${"5".repeat(64)}', 'c31b5654dfefd367', '2023-08-01', '2026-07-01', '2026-08-01', 1.047613,
      1.0000, 600, 52194, 282436, 3, 70, null, 7, 20261204);
  insert into mart.learned_pick_value
    (build_id, supplier_party_id, auction_attempt_id, auction_revision_id,
     multiple_ten_thousandths, expected_position_wins, memory_round_count, model_build_id)
  values (${VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8101, 9101, 9956, 0.53, 412, ${MODEL_BUILD}),
    (${VALUE_BUILD}, ${MY_SUPPLIER_PARTY_ID}, 8102, 9102, 9818, 0.5, 118, ${MODEL_BUILD});
  update mart.build set status = 'verified', computed_at = '2026-09-04T01:00:00Z', row_count = 2
   where build_id in (${MODEL_BUILD}, ${VALUE_BUILD});
  update mart.build set status = 'active', activated_at = '2026-09-04T01:00:00Z'
   where build_id in (${MODEL_BUILD}, ${VALUE_BUILD});
`;

const ledgerDatabase = disposableDatabase({
  task: "issue307-auction-ledger",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, { beforeActivation: async (client) => { await client.unsafe(openedSeed); } });
    await owner.unsafe(learnedSeed);
  },
});

describe("공고 장부 PostgreSQL 읽기", () => {
  test("같은 공고를 사업장별·기관별 두 경로로 읽어도 같은 줄이고, 낙찰은 하한 위 최저 투찰이다", async () => {
    await ledgerDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-307", workspaceName: "장부 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      const writer = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      // 9월 1일(UTC)에 켰다 — 9월 개찰 공고가 이용권 안이다.
      await writer.run((transaction) => new DrizzleLearnedPickSwitchStore().enable(transaction, {
        workspaceId: workspace.workspaceId,
        supplierPartyId: MY_SUPPLIER_PARTY_ID,
        actorPrincipalId: principalId,
        at: Temporal.Instant.from("2026-09-01T00:00:00Z"),
      }));

      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const useCase = new GetAuctionLedger(
        snapshot,
        new DrizzleRegisteredBusinessReader(),
        new DrizzleAuctionLedgerReader(),
        new DrizzleLearnedPickReader(database),
        fixedClock(Temporal.Instant.from("2026-12-08T00:00:00Z")),
      );
      const read = (scope: AuctionLedgerScope) => Effect.runPromise(useCase.execute({ workspaceId: workspace.workspaceId, scope }));
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
      const businessId = registered.business.registeredBusinessId;

      const byBusiness = await read({ kind: "business", registeredBusinessId: businessId, fromMonth: kstMonth("2026-09"), throughMonth: kstMonth("2026-09") });
      const byOrganization = await read({ kind: "organization", organizationId: TARGET_ORGANIZATION_ID, months: 12 });

      // 사업장별은 내 업체가 요약 revision 명단에 줄을 낸 8101 하나다. 기관별은 개찰 시각이 있는 8101·8102를 사업장마다 싣는다.
      expect(byBusiness.rows.map((row) => row.auctionAttemptId)).toEqual([8101n]);
      expect(byOrganization.rows.map((row) => [row.auctionAttemptId, row.registeredBusinessId])).toEqual([[8101n, businessId], [8102n, businessId]]);
      expect(byOrganization.rows[0]).toEqual(byBusiness.rows[0]!);
      expect(byBusiness.roundSummaryBuildId).toBe(ACTIVE_BUILD_ID);
      expect(byBusiness.learnedValueBuild).toEqual({ buildId: VALUE_BUILD, computedAt: Temporal.Instant.from("2026-09-04T01:00:00Z") });

      const response = auctionLedgerV1ResponseSchema.parse(toAuctionLedgerResponse(byOrganization));
      const pct = (value: string) => ({ value, unit: "percentage-points" });
      const won = (amount: string) => ({ amount, currency: "KRW" });
      expect(response.counts).toEqual({ rows: 2, awarded: 1, failed: 1, undetermined: 0 });
      expect(response.rows[0]).toMatchObject({
        auctionId: "8101",
        openedMonth: "2026-09",
        organization: { organizationId: TARGET_ORGANIZATION_ID.toString(), label: "남산초" },
        baseAmount: won("500000.00"),
        // 이 공고 하한 = 90.000 × 1.98
        floor: { rate: pct("178.2000"), amount: won("891000.00") },
        bidderCount: 3,
        // 개찰 1순위(89.002, 하한 아래)가 아니라 하한 위 최저(내 업체의 101.975)가 낙찰이다.
        outcome: { state: "awarded", winning: { rate: pct("201.9105"), amount: won("1009553.00") } },
        // 넣은 값은 내 업체의 낮은 줄(89.001, 하한미달)이지만 다른 줄이 하한 위 최저라 낙찰이다.
        own: { value: { rate: pct("176.2220"), amount: won("881110.00") }, belowFloor: true, won: true },
        // 90.000 × 0.9956 = 89.604%
        eatbid: { state: "value", value: { rate: pct("89.6040"), amount: won("448020.00") }, modelVersion: "207040fa1412" },
      });
      // 8102는 내 업체가 넣지 않았고 하한 위 투찰이 없어 유찰이다. 값은 이용권 안이라 학습 값을 싣는다.
      expect(response.rows[1]).toMatchObject({
        auctionId: "8102",
        own: null,
        outcome: { state: "failed" },
        eatbid: { state: "value", value: { rate: pct("88.3620"), amount: won("441810.00") } },
      });
    });
  }, 240_000);

  test("켜짐 이력이 없는 워크스페이스는 값이 있어도 이용권 밖이고 없는 기관은 실패로 닫는다", async () => {
    await ledgerDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-307-off", workspaceName: "꺼진 워크스페이스" });
      await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      const snapshot = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
      const useCase = new GetAuctionLedger(
        snapshot,
        new DrizzleRegisteredBusinessReader(),
        new DrizzleAuctionLedgerReader(),
        new DrizzleLearnedPickReader(database),
        fixedClock(Temporal.Instant.from("2026-12-08T00:00:00Z")),
      );
      const ledger = await Effect.runPromise(useCase.execute({
        workspaceId: workspace.workspaceId,
        scope: { kind: "organization", organizationId: TARGET_ORGANIZATION_ID, months: 12 },
      }));
      expect(ledger.rows.map((row) => row.eatbid)).toEqual([
        { state: "none", reason: "outside-pass" },
        { state: "none", reason: "outside-pass" },
      ]);
      // 학습 값을 묻지 않았으므로 값 build 근거도 없다.
      expect(ledger.learnedValueBuild).toBeNull();
      const missing = await Effect.runPromise(Effect.flip(useCase.execute({
        workspaceId: workspace.workspaceId,
        scope: { kind: "organization", organizationId: 999_999n, months: 12 },
      })));
      expect(missing.name).toBe("OrganizationNotFound");
    });
  }, 240_000);
});
