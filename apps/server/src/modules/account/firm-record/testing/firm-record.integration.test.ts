// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할이 `app.firm_record_link`를 읽고 쓰는 일과, 링크 하나로 그 업체의 12달 합계,
// 달별 수, 바로 다음 순위 공고, 값 비교를 한 번에 읽는 일이다(ADR 0163). 업체와 금액은 모두 지어낸 것이다.
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { firmRecordV1Operations } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { FOOD, MEATS, QUIET, seedFirms, signUp } from "../../../../../fixtures/firm-call.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { DrizzleFirmPeriodReader } from "../../../procurement/shared/firm-period/infrastructure/drizzle/drizzle-firm-period-reader";
import { DrizzleFirmValueComparisonReader } from "../../shared/firm-value-comparison/infrastructure/drizzle/drizzle-firm-value-comparison-reader";
import { FirmRecordLinkClosed } from "../application/firm-record-failures";
import { ManageFirmRecordLink } from "../application/manage-firm-record-link";
import { ReadFirmRecord } from "../application/read-firm-record";
import { DrizzleFirmRecordLinkStore } from "../infrastructure/drizzle/drizzle-firm-record-link-store";
import { DrizzleRecordHolderReader } from "../infrastructure/drizzle/drizzle-record-holder-reader";
import { randomRecordToken } from "../infrastructure/random-record-token";
import { toFirmRecordResponse } from "../presentation/http/firm-record.presenter";

type Databases = Parameters<Parameters<typeof withAccountDatabase>[0]>[0];

const MONDAY = "2027-01-04T00:30:00Z";
const wire = firmRecordV1Operations.getFirmRecord.successResponses[200].schema;

function setup(api: Databases["api"]) {
  const database = drizzle({ client: api });
  const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
  const snapshot = createUnitOfWork({
    transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
  });
  let now = Temporal.Instant.from(MONDAY);
  const clock = { now: () => now };
  const store = new DrizzleFirmRecordLinkStore();
  const periods = new DrizzleFirmPeriodReader();
  const manage = new ManageFirmRecordLink(unitOfWork, store, periods, clock, randomRecordToken);
  const records = new ReadFirmRecord(snapshot, store, periods, new DrizzleRecordHolderReader(), new DrizzleFirmValueComparisonReader(), clock);
  return {
    moveTo: (at: string) => { now = Temporal.Instant.from(at); },
    state: (supplierPartyId: bigint) => Effect.runPromise(manage.read(supplierPartyId)),
    issue: async (supplierPartyId: bigint, principalId: bigint) => Effect.runPromise(manage.issue({ supplierPartyId, principalId })),
    revoke: (supplierPartyId: bigint, principalId: bigint) => Effect.runPromise(manage.revoke({ supplierPartyId, principalId })),
    open: async (token: string) => wire.parse(toFirmRecordResponse(await Effect.runPromise(records.read(token)))),
    refusal: (token: string) => Effect.runPromise(Effect.flip(records.read(token))),
  };
}

/** 합계를 심은 공고 넷과 맞추고, 사업자번호와 기관 이름을 붙인다. */
async function completeFirm(owner: Databases["owner"]): Promise<void> {
  await owner.unsafe("set session_replication_role = replica");
  await owner.unsafe(`
    update mart.firm_period_summary
       set bid_count = 4, awarded_count = 0, average_award_count = 4.0 / 3, next_rank_count = 3, below_floor_count = 0, awarded_amount = 0, currency = 'KRW',
           main_area_bid_count = 4, single_item_bid_count = 4, several_item_bid_count = 0, first_item_bid_count = 4,
           recommendable_bid_count = null, unknown_floor_bid_count = null
     where build_id = 901 and supplier_party_id = ${FOOD};
    insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values (9501, 9007199254740993, '9000012316'), (9502, 91, 'org-41');
    update core.supplier_party set business_number_code_value_id = 9501 where supplier_party_id = ${FOOD};
    insert into core.organization_identifier (organization_id, code_value_id, observation_id) values (41, 9502, 1);
    insert into core.code_label_observation (code_value_id, observation_id, label, language, observed_at) values (9502, 1, '예시중학교', 'ko', '2026-11-01T00:00:00Z');`);
  await owner.unsafe("set session_replication_role = origin");
}

const publishComparison = `
  insert into mart.firm_value_comparison_build (comparison_build_id, from_month_kst, through_month_kst, model_version, computed_at, published_at, row_count)
  overriding system value values (1, '2026-01-01', '2026-11-01', 'model-example', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', 2);
  insert into mart.firm_value_comparison
    (comparison_build_id, supplier_party_id, opened_month_kst, compared_bid_count, actual_award_count, replay_award_count, expected_award_count)
  values (1, ${FOOD}, '2026-04-01', 50, 3, 9, 4.5), (1, ${FOOD}, '2026-11-01', 3, 0, 1, 0.9);`;

describe("투찰 기록 PostgreSQL 경계", () => {
  test("링크는 누를 때마다 같은 값으로 90일씩 늘고, 끄거나 기한이 지나면 열리지 않으며, 끈 값은 되살아나지 않는다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      const { principalId } = await signUp(api, "operator");
      const link = setup(api);

      expect(await link.state(FOOD)).toEqual({ supplierPartyId: FOOD, hasRecord: true, link: null });
      // 지난 12달에 결과가 정해진 공고가 없는 업체에는 만들지 않는다.
      expect(await link.issue(QUIET, principalId)).toBeNull();
      expect(await link.state(QUIET)).toEqual({ supplierPartyId: QUIET, hasRecord: false, link: null });

      // 두 운영자가 동시에 눌러도 같은 링크를 받는다.
      const [first, second] = await Promise.all([link.issue(FOOD, principalId), link.issue(FOOD, principalId)]);
      expect(second).toEqual(first!);
      expect(first!.expiresAt.toString()).toBe("2027-04-04T15:00:00Z");

      link.moveTo("2027-02-01T00:30:00Z");
      const extended = await link.issue(FOOD, principalId);
      expect(extended).toEqual({ token: first!.token, expiresAt: Temporal.Instant.from("2027-05-02T15:00:00Z") });
      expect((await link.open(first!.token)).firm.name).toBe("예시푸드");

      // 마지막 날까지 열리고 그 다음 날 0시에 닫힌다. 운영자에게도 없는 것으로 보인다.
      link.moveTo("2027-05-02T14:59:59Z");
      expect((await link.open(first!.token)).record.status).toBe("recorded");
      link.moveTo("2027-05-02T15:00:00Z");
      expect(await link.refusal(first!.token)).toBeInstanceOf(FirmRecordLinkClosed);
      expect((await link.state(FOOD)).link).toBeNull();

      // 기한이 지난 링크는 받은 사람의 대화방에 남아 있으므로 같은 값으로 다시 연다.
      expect((await link.issue(FOOD, principalId))!.token).toBe(first!.token);
      const other = await link.issue(MEATS, principalId);
      expect(await link.revoke(FOOD, principalId)).toEqual({ supplierPartyId: FOOD, hasRecord: true, link: null });
      expect(await link.refusal(first!.token)).toBeInstanceOf(FirmRecordLinkClosed);
      expect((await link.open(other!.token)).firm.name).toBe("예시축산");

      const renewed = await link.issue(FOOD, principalId);
      expect(renewed!.token).not.toBe(first!.token);
      expect(await link.refusal(first!.token)).toBeInstanceOf(FirmRecordLinkClosed);
      expect(await link.refusal(randomRecordToken())).toBeInstanceOf(FirmRecordLinkClosed);
    });
  }, 120_000);

  test("기록에는 그 업체의 합계, 모든 달, 낙찰 값과 가까운 순서의 공고, 고른 뒤 달의 비교만 실린다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await seedFirms(owner);
      await completeFirm(owner);
      const { principalId } = await signUp(api, "operator");
      const link = setup(api);
      const { token } = (await link.issue(FOOD, principalId))!;

      const before = await link.open(token);
      expect(before.contactPhoneNumber).toBeNull();
      expect(before.record).toMatchObject({ comparison: { status: "not-published" } });

      await owner.unsafe(publishComparison);
      await owner.unsafe(`insert into app.operator_contact_setting (phone_number, updated_at, updated_by_principal_id) values ('055-900-0000', '2027-01-01T00:00:00Z', ${principalId})`);
      const { firm, contactPhoneNumber, record } = await link.open(token);
      expect(firm).toEqual({ name: "예시푸드", maskedBusinessNumber: "900-00-***16" });
      expect(contactPhoneNumber).toBe("055-900-0000");
      if (record.status !== "recorded") throw new TypeError("기록이 있어야 한다");
      expect(record.period).toEqual({ fromKst: "2026-01-01", throughKst: "2026-12-31" });
      expect(record.totals).toEqual({
        bidCount: 4, awardedCount: 0, belowFloorCount: 0, averageAwardCount: "1.3", nextRankCount: 3, awardedAmount: { amount: "0.00", currency: "KRW" },
      });

      // 달의 합이 12달 합계와 같고, 기간 앞의 공고(2025년 12월 31일)는 세지 않는다.
      expect(record.months).toHaveLength(12);
      expect(record.months.filter((month) => month.bidCount > 0)).toEqual([
        { month: "2026-11", bidCount: 4, awardedCount: 0, belowFloorCount: 0, averageAwardCount: "1.3" },
      ]);

      // 사이에 다른 업체가 있는 공고는 빼고 가까운 순서다. 낙찰 업체와 같은 금액을 넣은 공고는 차이를 말하지 못해 맨 뒤다.
      expect(record.nextRanks.map((notice) => [notice.openedOn, notice.gapAmount?.amount, notice.gapRate.value])).toEqual([
        ["2026-11-03", "1000.00", "0.0100"], ["2026-11-03", "20.00", "0.0200"], ["2026-11-01", "0.00", "0.0000"],
      ]);
      expect(record.nextRanks[0]).toEqual({
        openedOn: "2026-11-03",
        organizationLabel: "예시중학교",
        title: "합성 공고",
        rosterSize: 3,
        ownAmount: { amount: "9001000.00", currency: "KRW" },
        awardedAmount: { amount: "9000000.00", currency: "KRW" },
        gapAmount: { amount: "1000.00", currency: "KRW" },
        ownRate: { value: "90.0100", unit: "percentage-points" },
        awardedRate: { value: "90.0000", unit: "percentage-points" },
        gapRate: { value: "0.0100", unit: "percentage-points" },
      } as never);

      // 값을 정하는 방식을 고를 때 본 4월은 빠진다.
      expect(record.comparison).toEqual({
        status: "compared",
        total: { comparedBidCount: 3, actualAwardCount: 0, eatbidAwardCount: 1 },
        months: [{ month: "2026-11", comparedBidCount: 3, actualAwardCount: 0, eatbidAwardCount: 1 }],
      });
    });
  }, 120_000);
});
