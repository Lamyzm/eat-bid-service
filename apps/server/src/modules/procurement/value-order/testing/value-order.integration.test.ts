// docker PostgreSQL이 필요한 통합 시험이다. `own-bid.fixture.ts`의 회차 위에 지어낸 배정을 얹는다. 여기서만 보는 것은 SQL이다 — 달을 고르는 창, 업체 대조,
// 명단에서 넣은 금액을 읽는 짝, api 역할의 읽기 권한. 계산과 판정은 `application/value-order.test.ts`가 본다.
import { describe, expect, test } from "bun:test";
import { operatorValueOrderBoardSchema, operatorValueOrderNoticesSchema } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";

import { disposableDatabase, type TestSql } from "../../../../../fixtures/disposable-database.fixture";
import { ACTIVE_BUILD_ID, conflictedBusinessNumber, myBusinessNumber, observeConflictingSupplier, seedOwnBid, unobservedBusinessNumber } from "../../../../../fixtures/own-bid.fixture";
import { createUnitOfWork, type TransactionDriver } from "../../../../platform/database/unit-of-work";
import type { AccountDatabase } from "../../../account/infrastructure/drizzle/account-sql";
import { DrizzleOperatorTaskReader } from "../../../account/infrastructure/drizzle/drizzle-operator-task-reader";
import { kstMonth } from "../../domain/kst-month";
import { GetValueOrderBoard } from "../application/get-value-order-board";
import { ListValueOrderNotices } from "../application/list-value-order-notices";
import { DrizzleValueOrderReader } from "../infrastructure/drizzle/drizzle-value-order-reader";
import { toOperatorValueOrderBoardResponse, toOperatorValueOrderNoticesResponse } from "../presentation/http/operator-value-order.presenter";

const NOW = "2026-09-20T03:00:00Z";

/**
 * 계정 1의 사업장은 11(업체 7701), 12(아직 관측되지 않은 번호), 13(업체 둘을 가리키는 번호)이다. 8200은 11이 하한 위 최저로 낙찰받고, 8102는 명단에 11이
 * 없고, 8103은 명단을 관측하지 못했다. 8200에는 8월 31일에 첫 값이 나간 계정 2의 줄도 있어 9월 집계에서 빠져야 한다.
 */
const seed = `
  insert into app.principal (principal_id) overriding system value values (1), (2);
  insert into app.workspace (workspace_id, name, operator_name) overriding system value values (1, '첫 계정', '고객 가'), (2, '둘째 계정', null);
  insert into app.registered_business (registered_business_id, workspace_id, business_number, registered_by_principal_id) overriding system value
  values (11, 1, '${myBusinessNumber}', 1), (12, 1, '${unobservedBusinessNumber}', 1), (13, 1, '${conflictedBusinessNumber}', 1), (21, 2, '${unobservedBusinessNumber}', 2);
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy) overriding system value
  values (7900, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values (7901, 7900, '17000');
  insert into core.code_label_observation (code_value_id, label, language, observed_at, observation_id) values (7901, '경남/전체', 'und', '2026-09-01T00:00:00Z', 6001);
  insert into core.auction_revision_code_value (auction_revision_id, code_value_id, role) values (9200, 7901, 'eligibility_area'), (9102, 7901, 'eligibility_area');
  update core.auction_revision set opened_at = '2026-09-10T05:00:00Z', planned_amount = 500000.00, source_category_label = '육류',
         roster_submission_count = 2, source_roster_size = 2, lineage_observed = true where auction_revision_id = 9200;
  insert into core.bid_submission (auction_revision_id, auction_attempt_id, opened_at, roster_ordinal, source_supplier_account_id, supplier_party_id, submitted_at,
         amount, effective_amount, currency, bid_rate, rank, source_status_code_value_id, observation_id)
  values (9200, 8200, '2026-09-10T05:00:00Z', 0, 7801, 7701, null, 450500.00, 450500.00, 'KRW', 90.100, 1, 7202, 6200),
         (9200, 8200, '2026-09-10T05:00:00Z', 1, 7802, 7702, null, 455000.00, 455000.00, 'KRW', 91.000, 2, 7201, 6200);
  insert into app.value_split_assignment (workspace_id, registered_business_id, auction_attempt_id, base_amount, assignment_sequence, floor_rate, multiple_ten_thousandths, amount,
         reason, method, method_version, expected_win_ratio, first_multiple_ten_thousandths, first_expected_win_ratio, expected_round_count, rule_version, assigned_at)
  values (1, 11, 8200, 500000, 1, 90.000, 9900, 445500, 'own', 'learned', 'v1', 0.02000000, 9900, 0.02000000, 80, 'split-1', '2026-08-31T15:00:00Z'),
         (1, 12, 8200, 500000, 2, 90.000, 10010, 450450, 'next', 'learned', 'v1', 0.01000000, 9900, 0.02000000, 80, 'split-1', '2026-10-01T00:00:00Z'),
         (1, 13, 8102, 500000, 1, 90.000, 9900, 445500, 'own', 'learned', 'v1', null, null, null, null, 'split-1', '2026-09-02T00:00:00Z'),
         (1, 11, 8102, 500000, 2, 90.000, 10010, 450450, 'next', 'learned', 'v1', null, null, null, null, 'split-1', '2026-09-02T00:01:00Z'),
         (2, 21, 8200, 500000, 1, 90.000, 9900, 445500, 'own', 'learned', 'v1', null, null, null, null, 'split-1', '2026-08-31T14:59:59Z'),
         (2, 21, 8200, 510000, 1, 90.000, 9900, 454410, 'own', 'learned', 'v1', null, null, null, null, 'split-1', '2026-09-03T00:00:00Z');
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1395-value-order",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await seedOwnBid(owner, {
      beforeActivation: async (building) => {
        await building.unsafe(`
          update mart.org_round_summary set opened_at = '2026-09-10T05:00:00Z', planned_amount = 500000.00 where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8200;
          update mart.org_round_summary set opened_at = '2026-09-06T05:00:00Z' where build_id = ${ACTIVE_BUILD_ID} and auction_attempt_id = 8102;`);
      },
    });
    await observeConflictingSupplier(owner);
    await owner.unsafe(seed);
  },
});

/** 배포 권한 파일이 준 api 역할로 읽고, 응답은 공개 계약을 거쳐 견준다. */
function screenOf(api: TestSql) {
  const database = drizzle({ client: api });
  const parts = [
    createUnitOfWork(database as TransactionDriver), new DrizzleValueOrderReader(),
    new DrizzleOperatorTaskReader(database as unknown as AccountDatabase), fixedClock(Temporal.Instant.from(NOW)),
  ] as const;
  return {
    board: async (month: string) => operatorValueOrderBoardSchema.parse(toOperatorValueOrderBoardResponse(
      await Effect.runPromise(new GetValueOrderBoard(...parts).execute({ month: kstMonth(month), areaId: null })))),
    notices: async (month: string) => operatorValueOrderNoticesSchema.parse(toOperatorValueOrderNoticesResponse(
      await Effect.runPromise(new ListValueOrderNotices(...parts).execute({
        month: kstMonth(month), areaId: null, registeredBusinessId: null, multipleOnly: false, offset: 0, limit: 12,
      })))),
  };
}

describe("값 배정 순서(PostgreSQL)", () => {
  test("첫 값이 나간 KST 달에만 세고 그 공고의 늦은 배정까지 읽으며, 사업장의 업체 대조와 실제 낙찰이 붙는다", async () => {
    await withDatabase(async ({ api }) => {
      const screen = screenOf(api);
      const board = await screen.board("2026-09");
      expect(board).toMatchObject({ firstMonth: "2026-08", ruleVersions: ["split-1"], summary: { noticeCount: 2, multipleBusinessNoticeCount: 2 } });
      expect(board.businesses.map((row) => [row.registeredBusinessId, row.noticeCount, row.wonCount, row.expectation.changePercent, row.mainArea?.label]))
        .toEqual([["12", 1, 0, -50, "경남/전체"], ["11", 2, 1, 0, "경남/전체"], ["13", 1, 0, null, "경남/전체"]]);
      expect(board.businesses[1]?.customer.name).toEqual({ kind: "operator", text: "고객 가" });
      expect(board.areas.map((row) => [row.area?.label, row.noticeCount, row.assignmentCount])).toEqual([["경남/전체", 2, 4]]);
      const august = await screen.board("2026-08");
      expect(august.businesses.map((row) => [row.registeredBusinessId, row.noticeCount])).toEqual([["21", 1]]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("공고마다 실제로 넣은 금액으로 결과를 정하고 명단에 없으면 안 넣음, 업체를 가리지 못하면 모름이다", async () => {
    await withDatabase(async ({ api }) => {
      const { total, notices } = await screenOf(api).notices("2026-09");
      expect(total).toBe(2);
      const [second, first] = notices;
      expect(first).toMatchObject({
        auctionAttemptId: "8200", organizationLabel: "남산초", itemLabel: "육류", openedAt: "2026-09-10T05:00:00Z", largestChangePercent: -50,
        result: { state: "won", registeredBusinessId: "11" }, floor: { rate: { value: "90.0000" } },
      });
      expect(first?.assignments.map((row) => [row.registeredBusinessId, row.value.rate.value, row.result, row.bid])).toEqual([
        ["11", "89.1000", "won", { rate: { unit: "percentage-points", value: "90.1000" }, amount: { amount: "450500.00", currency: "KRW" }, sameAsAssigned: false }],
        ["12", "90.0900", "not-bid", null],
      ]);
      expect(second?.assignments.map((row) => [row.registeredBusinessId, row.result])).toEqual([["13", "unknown"], ["11", "not-bid"]]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("명단이 0줄로 온 공고는 안 넣음이나 유찰이라 하지 않고, 원천이 유찰이라고 한 공고만 유찰이다", async () => {
    await withDatabase(async ({ owner, api }) => {
      await owner.unsafe(`
        delete from core.bid_submission where auction_revision_id = 9102;
        update core.auction_revision set roster_submission_count = 0, source_roster_size = 0 where auction_revision_id = 9102;`);
      const resultOf = async () => {
        const notice = (await screenOf(api).notices("2026-09")).notices.find((row) => row.auctionAttemptId === "8102");
        return [notice?.result.state, notice?.assignments.map((row) => row.result)];
      };
      expect(await resultOf()).toEqual(["unknown", ["unknown", "unknown"]]);
      await owner.unsafe("update core.auction_revision set source_status = '유찰' where auction_revision_id = 9102;");
      expect(await resultOf()).toEqual(["failed", ["failed", "failed"]]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
