// docker PostgreSQL이 필요한 통합 테스트다. `own-bid.fixture.ts`의 회차 위에 개찰 사실과 학습 맞춤 값 build를 얹는다.
// 여기서만 확인되는 것은 SQL이다 — 활성 회차 요약 위에서 하한 위 최저를 명단 투찰률로 가리는지, 사업장별(내 투찰에서 출발)과
// 기관별((build, 기관)에서 출발)이 같은 (공고, 사업장)에 같은 줄을 내는지, 이용권·지정 이력·학습 값을 API 역할로 읽는지.
import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { DrizzleAccountRepository, type AccountDatabase } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { DrizzleRegisteredBusinessReader } from "../modules/account/infrastructure/drizzle/drizzle-registered-business-reader";
import { GetAuctionLedger, type AuctionLedgerScope } from "../modules/procurement/application/get-auction-ledger";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import { CachedAuctionLedgerReader } from "../modules/procurement/infrastructure/caching/cached-auction-ledger-reader";
import { DrizzleAuctionLedgerReader } from "../modules/procurement/infrastructure/drizzle/drizzle-auction-ledger-reader";
import { DrizzleLearnedPickReader } from "../modules/procurement/infrastructure/drizzle/drizzle-learned-pick-reader";
import { toAuctionLedgerResponse } from "../modules/procurement/presentation/http/auction-ledger.presenter";
import { createUnitOfWork } from "../platform/database/unit-of-work";
import { auctionLedgerV1ResponseSchema } from "@eatbid/contracts";
import { disposableDatabase } from "../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, MY_SUPPLIER_PARTY_ID, myBusinessNumber, seedOwnBid, TARGET_ORGANIZATION_ID } from "../../fixtures/own-bid.fixture";

const MODEL_BUILD = 701n;
const VALUE_BUILD = 712n;

/**
 * 8101(내 업체가 89.001·101.975 두 줄, 다른 업체 89.002)과 8102(다른 업체만 89.002·89.003)를 개찰한 회차로 바꾼다. 요약의 기초금액은
 * 500,000원, 예정가격은 990,000원이라 기초금액 대비 배율이 1.98이다 — 합성 값이며 환산 식을 가르기 쉽게 고른 값이다. 8101만
 * 낙찰방식 003을 관측했다(월별 보고 칸, #1147). mart 줄은 build가 building일 때만 쓸 수 있어 활성화 전에 넣는다.
 * 명단 금액은 투찰률과 맞되 투찰률을 되돌린 금액보다 몇 원 많다 — 값이 적힌 금액에서 나왔는지 가르려는 것이다(#1604).
 */
const openedSeed = `
  update mart.org_round_summary
     set opened_at = '2026-09-05T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update mart.org_round_summary
     set opened_at = '2026-09-06T05:00:00Z', planned_amount = 990000.00
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value values (7650, 'eat:award-method', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values (7651, 7650, '003');
  update mart.org_round_summary set award_method_code_value_id = 7651
   where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8101;
  update core.bid_submission set effective_amount = 881115.00 where auction_revision_id = 9101 and bid_rate = 89.001;
  update core.bid_submission set effective_amount = 881125.00 where auction_revision_id in (9101, 9102) and bid_rate = 89.002;
  update core.bid_submission set effective_amount = 881135.00 where auction_revision_id = 9102 and bid_rate = 89.003;
`;

/**
 * 단독입찰 처리 방법을 회차마다 정한다(8101은 학습 값이 입력 변화로 막히지 않게 새 해석 9111에도 같은 코드). 8101은 허용함이라 하한 위 한 곳(내 업체)이 그대로 낙찰이고, 8102는 허용안함인데 다른 업체가
 * 하한 위 90.500 한 줄을 더 낸다 — 하한 위 최저만 세면 낙찰이지만 eaT는 혼자 들어온 공고를 유찰로 닫는다.
 */
const soloBidSeed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7600, 'eat:solo-bid-method', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (7601, 7600, '001'), (7602, 7600, '002');
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role)
  values (9101, 7601, 'solo_bid_method'), (9111, 7601, 'solo_bid_method'), (9102, 7602, 'solo_bid_method');
  insert into core.bid_submission
    (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal,
     source_supplier_account_id, supplier_party_id, submitted_at, amount, effective_amount,
     currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9102, 8102, '2026-09-06T05:00:00Z', 2, 7802, 7702, null,
      43600000.00, 895955.00, 'KRW', 90.500, 3, 7201, 6102);
`;

/** eaT가 8102를 다른 업체(7702)의 90.500으로 낙찰했다고 관측한 결정이다. */
const awardSeed = `
  insert into core.award_decision
    (auction_revision_id, auction_attempt_id, awarded_roster_ordinal, source_supplier_account_id, supplier_party_id,
     awarded_at, awarded_amount, currency, awarded_rate, runner_up_rate, source_status_code_value_id, observation_id)
  values (9102, 8102, 2, 7802, 7702, '2026-09-06T00:00:00Z', 43600000.00, 'KRW', 90.500, null, 7202, 6102);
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
    await owner.unsafe(soloBidSeed);
  },
});

describe("공고 장부 PostgreSQL 읽기", () => {
  test("닫힌 달 재사용을 거쳐도 업체 장부 줄이 원래 SQL과 같다 — 회차가 이번 달 쪽일 때와 닫힌 달 쪽일 때 모두", async () => {
    // ADR 0113 결정 4: 창을 닫힌 달과 이번 달로 나눠 읽어 붙인 결과가 창 전체를 한 번에 읽은 결과와 같아야 한다. 9월 5일 개찰 회차가
    // 9월 10일 시계에서는 이번 달 몫, 10월 10일 시계에서는 닫힌 달 몫에 든다. 두 번째 호출은 재사용 적중 경로다.
    await ledgerDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const raw = new DrizzleAuctionLedgerReader();
      const window = {
        supplierPartyId: MY_SUPPLIER_PARTY_ID,
        openedFrom: Temporal.Instant.from("2025-12-31T15:00:00Z"),
        openedBefore: Temporal.Instant.from("2026-12-08T00:00:00Z"),
      };
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const expected = await snapshot.run((handle) => raw.findBySupplier(handle, window));
      expect(expected.map((fact) => fact.auctionAttemptId)).toContain(8101n);
      for (const now of ["2026-09-10T03:00:00Z", "2026-10-10T03:00:00Z"]) {
        const cached = new CachedAuctionLedgerReader(raw, fixedClock(Temporal.Instant.from(now)));
        const first = await snapshot.run((handle) => cached.findBySupplier(handle, window));
        const second = await snapshot.run((handle) => cached.findBySupplier(handle, window));
        expect(first).toEqual(expected);
        expect(second).toEqual(expected);
      }
    });
  });

  test("사업장 경로도 물으면 낙찰 업체 후보를 싣고, 안 물으면 지금 줄 그대로이며 닫힌 달 재사용이 두 모양을 섞지 않는다", async () => {
    // 지도 낙찰 소식의 "넣은 공고"가 낙찰 업체 이름을 보인다(ADR 0106 결정 5, #808). 결과 화면·운영자 장부는 묻지 않는다.
    await ledgerDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const raw = new DrizzleAuctionLedgerReader();
      const window = {
        supplierPartyId: MY_SUPPLIER_PARTY_ID,
        openedFrom: Temporal.Instant.from("2025-12-31T15:00:00Z"),
        openedBefore: Temporal.Instant.from("2026-12-08T00:00:00Z"),
      };
      const snapshot = createUnitOfWork({
        transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
      });
      const plain = await snapshot.run((handle) => raw.findBySupplier(handle, window));
      const named = await snapshot.run((handle) => raw.findBySupplier(handle, { ...window, withWinner: true }));
      expect(plain.every((fact) => !("winnerParty" in fact))).toBe(true);
      // 8101의 하한 위 최저(101.975)는 내 업체 줄이다. 내 업체 줄에는 라벨이 없다.
      expect(named.map((fact) => [fact.auctionAttemptId, fact.winnerParty])).toEqual([
        [8101n, { supplierPartyId: MY_SUPPLIER_PARTY_ID, label: null }],
      ]);
      expect(named.map(({ winnerParty: _winner, ...rest }) => rest)).toEqual([...plain]);

      // 10월 시계에서는 9월이 닫힌 달 몫이라 재사용 적중 경로를 탄다. 먼저 읽은 모양이 다른 호출자에게 가면 안 된다.
      const cached = new CachedAuctionLedgerReader(raw, fixedClock(Temporal.Instant.from("2026-10-10T03:00:00Z")));
      expect(await snapshot.run((handle) => cached.findBySupplier(handle, window))).toEqual(plain);
      expect(await snapshot.run((handle) => cached.findBySupplier(handle, { ...window, withWinner: true }))).toEqual(named);
      expect(await snapshot.run((handle) => cached.findBySupplier(handle, window))).toEqual(plain);
    });
  }, 240_000);

  test("같은 공고를 사업장별·기관별 두 경로로 읽어도 같은 줄이고, 낙찰은 하한 위 최저 투찰이다", async () => {
    await ledgerDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-307", workspaceName: "장부 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      // 9월 1일(UTC)부터 이용권만 있다 — 옛 스위치 줄 없이도 9월 개찰 공고가 이용권 안이다(ADR 0090 결정 10).
      await owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
        values (${workspace.workspaceId}, '2026-09-01T00:00:00Z', '2027-01-01T00:00:00Z', 'pilot', now())`;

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

      const byBusiness = await read({ kind: "business", registeredBusinessId: businessId, fromMonth: kstMonth("2026-09"), throughMonth: kstMonth("2026-09"), withBeforePass: false });
      const byOrganization = await read({ kind: "organization", organizationId: TARGET_ORGANIZATION_ID, months: 12, withWinner: false });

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
        // 개찰 1순위(89.002, 하한 아래)가 아니라 하한 위 최저(내 업체의 101.975)가 낙찰이다. 그 줄은 금액을 몰라 투찰률을 옮긴다.
        outcome: { state: "awarded", winning: { rate: pct("201.9105"), amount: won("1009553.00") } },
        // 넣은 값은 내 업체의 낮은 줄(89.001, 하한미달)에 적힌 금액이지만 다른 줄이 하한 위 최저라 낙찰이다.
        own: { value: { rate: pct("176.2230"), amount: won("881115.00") }, belowFloor: true, won: true },
        // 90.000 × 0.9956 = 89.604%
        eatbid: { state: "value", value: { rate: pct("89.6040"), amount: won("448020.00") }, modelVersion: "207040fa1412" },
      });
      // 8102는 내 업체가 넣지 않았고 하한 위가 다른 업체 한 곳뿐인데 단독입찰 허용안함이라 유찰이다. 값은 이용권 안이라 학습 값을 싣는다.
      expect(response.rows[1]).toMatchObject({
        auctionId: "8102",
        own: null,
        outcome: { state: "failed" },
        eatbid: { state: "value", value: { rate: pct("88.3620"), amount: won("441810.00") } },
      });
    });
  }, 240_000);

  test("eaT 낙찰 결정이 관측된 회차는 단독입찰 유찰 계산보다 그 결정을 결과로 싣는다", async () => {
    await ledgerDatabase.withDatabase(async ({ api, owner }) => {
      await owner.unsafe(awardSeed);
      // 이름은 그 업체의 가장 최근 명단 줄 라벨이다. 내 업체(7701) 줄에는 라벨이 없다.
      await owner.unsafe("update core.bid_submission set supplier_label = '외부 업체' where supplier_party_id = 7702 and auction_revision_id = 9102");
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-310-award", workspaceName: "낙찰 결정 워크스페이스" });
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
        scope: { kind: "organization", organizationId: TARGET_ORGANIZATION_ID, months: 12, withWinner: true },
      }));
      const response = auctionLedgerV1ResponseSchema.parse(toAuctionLedgerResponse(ledger));
      expect(response.calculationVersion).toBe("auction-ledger-6");
      // 낙찰 업체는 결과와 같은 길로 고른다 — 8101은 하한 위 최저(내 업체, 라벨 없음), 8102는 관측된 결정의 업체다.
      expect(response.rows.map((row) => row.winner)).toEqual([{ name: null }, { name: "외부 업체" }]);
      // include=winner-party면 같은 낙찰 업체에 업체 id를 붙인다 — 이름 대신 이 id로 묶는다(#1119).
      const withParty = auctionLedgerV1ResponseSchema.parse(toAuctionLedgerResponse(ledger, { winnerParty: true }));
      expect(withParty.rows.map((row) => row.winner?.name)).toEqual([null, "외부 업체"]);
      expect(withParty.rows[0]?.winner?.supplierPartyId).toBe(MY_SUPPLIER_PARTY_ID.toString());
      expect(withParty.rows[1]?.winner?.supplierPartyId).toMatch(/^[1-9]\d*$/);
      expect(withParty.rows[1]?.winner?.supplierPartyId).not.toBe(MY_SUPPLIER_PARTY_ID.toString());
      expect(response.counts).toEqual({ rows: 2, awarded: 2, failed: 0, undetermined: 0 });
      // 계산이 아니라 관측된 결정이 가리키는 명단 줄의 금액이다 — 895,955 ÷ 500,000 = 179.191%. 결정에 적힌 금액은 쓰지 않는다.
      expect(response.rows[1]).toMatchObject({
        auctionId: "8102",
        own: null,
        outcome: { state: "awarded", winning: { rate: { value: "179.1910", unit: "percentage-points" }, amount: { amount: "895955.00" } } },
      });
    });
  }, 240_000);

  test("살아 있는 이용권이 없는 워크스페이스는 옛 스위치가 켜져 있어도 이용권 밖이고 없는 기관은 실패로 닫는다", async () => {
    await ledgerDatabase.withDatabase(async ({ api, owner }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-307-off", workspaceName: "꺼진 워크스페이스" });
      await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      // 취소한 이용권, 해지로 비운 이용권(시작 = 끝), 옛 스위치 줄은 모두 장부의 이용권이 아니다.
      await owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at, canceled_at, canceled_by_principal_id)
        values (${workspace.workspaceId}, '2026-09-01T00:00:00Z', '2026-12-01T00:00:00Z', 'pilot', now(), now(), ${principalId})`;
      await owner`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
        values (${workspace.workspaceId}, '2026-09-10T00:00:00Z', '2026-09-10T00:00:00Z', 'pilot', now())`;
      await owner`
        insert into app.learned_pick_enablement (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
        values (${workspace.workspaceId}, ${MY_SUPPLIER_PARTY_ID}, '2026-09-01T00:00:00Z', ${principalId})`;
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
        scope: { kind: "organization", organizationId: TARGET_ORGANIZATION_ID, months: 12, withWinner: false },
      }));
      expect(ledger.rows.map((row) => row.eatbid)).toEqual([
        { state: "none", reason: "outside-pass" },
        { state: "none", reason: "outside-pass" },
      ]);
      // 학습 값을 묻지 않았으므로 값 build 근거도 없다.
      expect(ledger.learnedValueBuild).toBeNull();
      const missing = await Effect.runPromise(Effect.flip(useCase.execute({
        workspaceId: workspace.workspaceId,
        scope: { kind: "organization", organizationId: 999_999n, months: 12, withWinner: false },
      })));
      expect(missing.name).toBe("OrganizationNotFound");
    });
  }, 240_000);

  test("이용권이 없어도 이용권 전 값을 물으면 개찰 달보다 먼저 학습한 모형의 값을 근거와 함께 따로 싣는다", async () => {
    await ledgerDatabase.withDatabase(async ({ api }) => {
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-394-before", workspaceName: "이용권 전 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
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
        scope: {
          kind: "business",
          registeredBusinessId: registered.business.registeredBusinessId,
          fromMonth: kstMonth("2026-09"),
          throughMonth: kstMonth("2026-09"),
          withBeforePass: true,
        },
      }));
      const [row] = auctionLedgerV1ResponseSchema.parse(toAuctionLedgerResponse(ledger)).rows;
      // 이용권 판정은 그대로다. 미리 계산해 둔 값은 따로 싣고, 근거는 2026-07까지 학습한 9월 모형이다.
      expect(row?.eatbid).toEqual({ state: "none", reason: "outside-pass" });
      expect(row?.beforePass).toEqual({
        value: { rate: { value: "89.6040", unit: "percentage-points" }, amount: { amount: "448020.00", currency: "KRW" } },
        modelVersion: "207040fa1412",
        trainingFromMonth: "2023-08",
        trainingThroughMonth: "2026-07",
      });
      expect(ledger.learnedValueBuild).not.toBeNull();
    });
  }, 240_000);
  test("월별 보고 칸을 물으면 회차 요약의 낙찰방식을 체계·코드와 함께 싣고, 관측되지 않은 회차는 null이다(#1147)", async () => {
    await ledgerDatabase.withDatabase(async ({ api }) => {
      // 8101만 낙찰방식 003을 관측했다(`openedSeed`). 8102는 코드가 없다.
      const database = drizzle({ client: api });
      const account = new DrizzleAccountRepository(database as unknown as AccountDatabase);
      const { workspace, principalId } = await account.initializeAccount({ subject: "ledger-1147-report", workspaceName: "월별 보고 워크스페이스" });
      const registered = await account.registerBusiness({ workspaceId: workspace.workspaceId, principalId, businessNumber: myBusinessNumber });
      if (registered.kind !== "registered") throw new Error("픽스처 사업장 등록이 실패했다");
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
        scope: {
          kind: "business",
          registeredBusinessId: registered.business.registeredBusinessId,
          fromMonth: kstMonth("2026-09"),
          throughMonth: kstMonth("2026-09"),
          withBeforePass: true,
          withReport: true,
        },
      }));
      const rows = auctionLedgerV1ResponseSchema.parse(toAuctionLedgerResponse(ledger)).rows;
      const byAuction = new Map(rows.map((row) => [row.auctionId, row.awardMethod]));
      expect(byAuction.get("8101")).toEqual({ codeValueId: "7651", code: "003", scheme: "eat:award-method", label: null });
      expect([...byAuction.entries()].filter(([id]) => id !== "8101").every(([, method]) => method === null)).toBe(true);
    });
  }, 240_000);
});
