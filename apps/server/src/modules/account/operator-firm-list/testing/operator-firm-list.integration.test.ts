// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 API 역할이 실제 표를 읽고 쓰는 일이다. 활성 build의 업체만 나오는지, 우리 고객과
// 전화하지 않을 업체와 계정이 든 자리가 업체 줄에 붙는지, 마지막에 적은 기준이 지금 값인지를 본다(ADR 0157).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { operatorFirmListV1Operations } from "@eatbid/contracts";
import { canonicalDecimal, fixedClock, ratio, Temporal } from "@eatbid/domain";

import { linkedSupplierPartyId, observedBusinessNumber, withAccountDatabase } from "../../../../../fixtures/account.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "../../../procurement/infrastructure/drizzle/drizzle-auction-reader";
import { DrizzleEligibilityAreaReader } from "../../../procurement/infrastructure/drizzle/drizzle-eligibility-area-reader";
import { DrizzleFirmPeriodReader } from "../../../procurement/shared/firm-period/infrastructure/drizzle/drizzle-firm-period-reader";
import { DrizzleAccountRepository, type AccountDatabase } from "../../infrastructure/drizzle/drizzle-account-repository";
import { ListedFirms } from "../../shared/listed-firms/application/listed-firms";
import type { FirmListRule } from "../../shared/listed-firms/domain/firm-standing";
import { DrizzleListedFirmStore } from "../../shared/listed-firms/infrastructure/drizzle/drizzle-listed-firm-store";
import { ExcludedAreaNotSelectable } from "../application/firm-list-failures";
import { ReadFirmList } from "../application/read-firm-list";
import { SetFirmListRule } from "../application/set-firm-list-rule";
import { DrizzleFirmListRuleWriter } from "../infrastructure/drizzle/drizzle-firm-list-rule-writer";
import { toFirmListResponse } from "../presentation/http/operator-firm-list.presenter";

type Client = Parameters<Parameters<typeof withAccountDatabase>[0]>[0]["api"];

const GYEONGNAM = 9102n;
const GIMHAE = 9103n;
const CHANGWON = 9104n;
const MEAT = 9202n;
const POULTRY = 9201n;
const DECLINED_FIRM = 501n;
const QUIET_FIRM = 502n;

const codes = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (91, 'eat:eligibility-area', 'eat', 'immutable', 'open'), (92, 'eatbid:auction-item', 'eatbid', 'product-managed', 'effective-dated');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM}, 91, '15000'), (${GIMHAE}, 91, '15653'), (${CHANGWON}, 91, '15714'), (${POULTRY}, 92, '가금류'), (${MEAT}, 92, '육류');`;

/** 활성 build(901)와 아직 만드는 build(902)다. 만드는 중인 줄은 어느 응답에도 나오면 안 된다. */
const builds = `
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('0f8fad5b-d9cb-469f-a165-70867728950e', 'eat-900', 'release-900', 'planned', '2026-12-31T15:00:00Z'),
         ('7c9e6679-7425-40de-944b-e07fc1f90ae7', 'eat-901', 'release-901', 'planned', '2026-12-31T15:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (901, 'firm_round_entry', '0f8fad5b-d9cb-469f-a165-70867728950e', 'v1', repeat('a', 40), 'eat:eligibility-area', 'building', '2026-12-31T15:00:00Z', '2026-12-31T15:00:00Z');
  insert into mart.firm_period_summary (
    build_id, supplier_party_id, period_from_kst, period_through_kst, supplier_label, bid_count, awarded_count, average_award_count,
    next_rank_count, below_floor_count, awarded_amount, currency, last_opened_at,
    high_bid_floor_multiplier, high_bid_count, high_bid_awarded_count, high_bid_average_award_count,
    seat_area_code_value_ids, main_area_code_value_id, main_area_bid_count, single_item_bid_count, several_item_bid_count,
    first_item_code_value_id, first_item_bid_count, second_item_code_value_id, second_item_bid_count, recommendable_bid_count, unknown_floor_bid_count)
  values
    (901, ${linkedSupplierPartyId}, '2026-01-01', '2026-12-31', '예시푸드', 300, 2, 8.25, 3, 40, 2500000, 'KRW', '2026-12-30T15:30:00Z',
     1.2, 10, 0, 0.25, '{${GIMHAE},${CHANGWON}}', ${GIMHAE}, 290, 200, 0, ${MEAT}, 195, ${POULTRY}, 5, 90, 1),
    (901, ${DECLINED_FIRM}, '2026-01-01', '2026-12-31', '예시축산', 30, 4, 3.05, 0, 0, null, null, '2026-12-20T02:00:00Z',
     1.2, 0, 0, 0, '{${CHANGWON}}', ${CHANGWON}, 30, 30, 0, ${MEAT}, 20, ${POULTRY}, 10, 6, 0),
    (901, ${QUIET_FIRM}, '2026-01-01', '2026-12-31', '', 5, 0, 0.5, 0, 1, 0, 'KRW', '2026-02-02T02:00:00Z',
     1.2, 0, 0, 0, '{}', null, null, 0, 0, null, null, null, null, null, null);
  update mart.build set status = 'verified', computed_at = '2026-12-31T16:00:00Z', row_count = 3 where build_id = 901;
  update mart.build set status = 'active', activated_at = '2026-12-31T16:01:00Z' where build_id = 901;
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (902, 'firm_round_entry', '7c9e6679-7425-40de-944b-e07fc1f90ae7', 'v1', repeat('a', 40), 'eat:eligibility-area', 'building', '2026-12-31T15:00:00Z', '2026-12-31T15:00:00Z');
  insert into mart.firm_period_summary (
    build_id, supplier_party_id, period_from_kst, period_through_kst, bid_count, awarded_count, average_award_count, next_rank_count, below_floor_count,
    last_opened_at, seat_area_code_value_ids, single_item_bid_count, several_item_bid_count)
  values (902, 777, '2026-01-01', '2026-12-31', 1, 0, 0.5, 0, 0, '2026-12-30T02:00:00Z', '{}', 0, 0);`;

// 예시 값이다. 실제 기준은 운영자가 화면에서 적는다.
const rule: FirmListRule = {
  minimumBidCount: 100,
  minimumAverageAwardCount: canonicalDecimal("2.0", 1),
  awardShareBelow: ratio(canonicalDecimal("0.500000", 6)),
  activeWithinDays: 30,
  highBidFloorMultiplier: canonicalDecimal("1.3000", 4),
  singleSeatShare: ratio(canonicalDecimal("0.900000", 6)),
  excludedAreaCodeValueIds: [CHANGWON, CHANGWON],
  recommendableShareBelow: ratio(canonicalDecimal("0.300000", 6)),
};

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const failure = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(Effect.flip(effect));

function setup(api: Client, now: string, customerWorkspaceIds: readonly bigint[] = []) {
  const database = drizzle({ client: api });
  const unitOfWork = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
  const clock = fixedClock(Temporal.Instant.from(now));
  const firms = new ListedFirms(new DrizzleFirmPeriodReader(), new DrizzleListedFirmStore());
  return {
    list: new ReadFirmList(unitOfWork, firms, { counted: async () => new Map(customerWorkspaceIds.map((id) => [id, "active" as const])) }, clock),
    rules: new SetFirmListRule(unitOfWork, new DrizzleFirmListRuleWriter(), new DrizzleEligibilityAreaReader(database as unknown as AuctionReadDatabase), clock),
  };
}

async function account(api: Client, subject: string) {
  const accounts = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
  const created = await accounts.initializeAccount({ subject, workspaceName: "내 워크스페이스" });
  return { workspaceId: created.workspace.workspaceId, principalId: created.principalId };
}

const FIRST = "2027-01-01T01:00:00Z";
const LATER = "2027-01-02T01:00:00Z";
const wire = operatorFirmListV1Operations.getOperatorFirmList.successResponses[200].schema;

describe("운영자 업체 목록 PostgreSQL 경계", () => {
  test("센 build도 기준도 없으면 빈 목록과 null이고, 활성 build가 생기면 그 build의 업체만 투찰이 많은 순으로 낸다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(codes);
      expect(await run(setup(api, FIRST).list.read())).toMatchObject({ build: null, rule: null, areas: [], firms: [] });

      await owner.unsafe(builds);
      const view = await run(setup(api, FIRST).list.read());
      expect(view.build).toMatchObject({ lineage: { buildId: 901n }, fromKst: "2026-01-01", throughKst: "2026-12-31", highBidFloorMultiplier: "1.2000" });
      const response = wire.parse(toFirmListResponse(view, { recommendableBids: false }));
      expect(response.firms.map((firm) => firm.supplierPartyId)).toEqual([linkedSupplierPartyId, DECLINED_FIRM, QUIET_FIRM].map(String));
      expect(response.firms[0]).toEqual({
        supplierPartyId: linkedSupplierPartyId.toString(),
        supplierLabel: "예시푸드",
        bidCount: 300,
        awardedCount: 2,
        averageAwardCount: "8.3",
        nextRankCount: 3,
        belowFloorCount: 40,
        awardedAmount: { amount: "2500000.00", currency: "KRW" },
        // 15:30Z는 KST로 다음 날이다.
        lastOpenedOn: "2026-12-31",
        highBids: { bidCount: 10, awardedCount: 0 },
        mainAreaCodeValueId: GIMHAE.toString(),
        items: { kind: "known", items: ["육류"] },
        standing: null,
        setAside: [],
      });
      // 금액을 모르는 낙찰이 있는 업체와 낙찰이 없는 업체를 섞지 않고, 빈 상호는 이름을 모르는 것이다.
      expect(response.firms.slice(1).map((firm) => [firm.supplierLabel, firm.awardedAmount, firm.items.kind])).toEqual([
        ["예시축산", null, "known"], [null, { amount: "0.00", currency: "KRW" }, "unknown"],
      ]);
      expect(response.areas.map((area) => area.code)).toEqual(["15653", "15714"]);
      // 물은 요청에만 추천을 받을 수 있는 공고의 수를 싣는다. 세지 않은 줄은 0건이 아니라 null이다.
      expect(wire.parse(toFirmListResponse(view, { recommendableBids: true })).firms.map((firm) => firm.recommendableBids))
        .toEqual([{ bidCount: 90, unknownFloorBidCount: 1 }, { bidCount: 6, unknownFloorBidCount: 0 }, null]);
    });
  }, 120_000);

  test("기준을 적으면 마지막 기준으로 묶음을 나누고, 우리 고객과 전화하지 않을 업체와 빼는 지역을 업체 줄에 붙인다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      await owner.unsafe(codes);
      await owner.unsafe(builds);
      const operator = await account(api, "firm-list-operator");
      const customer = await account(api, "firm-list-customer");
      await owner`
        insert into app.registered_business (workspace_id, business_number, registered_at, registered_by_principal_id)
        values (${customer.workspaceId.toString()}, ${observedBusinessNumber}, ${FIRST}, ${customer.principalId.toString()})`;
      // 껐다가 다시 켠 업체와 켰다가 끈 업체다. 마지막 줄만 본다.
      for (const [firm, declined] of [[DECLINED_FIRM, false], [DECLINED_FIRM, true], [QUIET_FIRM, true], [QUIET_FIRM, false]] as const) {
        await owner.unsafe(`insert into core.supplier_party (supplier_party_id, type) overriding system value values (${firm}, 'company') on conflict do nothing`);
        await owner.unsafe(`insert into app.sales_decline_change (supplier_party_id, declined, reason, changed_by_principal_id, changed_at)
          values (${firm}, ${declined}, ${declined ? "'예시 사유'" : "null"}, ${operator.principalId}, now())`);
      }

      const first = setup(api, FIRST, [customer.workspaceId]);
      await run(first.rules.set({ rule: { ...rule, minimumBidCount: 1 }, actorPrincipalId: operator.principalId }));
      const later = setup(api, LATER, [customer.workspaceId]);
      const saved = await run(later.rules.set({ rule, actorPrincipalId: operator.principalId }));
      expect(saved).toEqual({ ...rule, excludedAreaCodeValueIds: [CHANGWON], changedAt: Temporal.Instant.from(LATER) });

      const view = await run(later.list.read());
      expect(view.rule).toEqual(saved);
      // 예시푸드도 빼는 지역의 공고에 넣었지만 가장 많이 넣은 지역이 달라 남는다.
      expect(view.firms.map((firm) => [firm.totals.supplierPartyId, firm.placement])).toEqual([
        [linkedSupplierPartyId, { standing: { bidsMany: true, awardedFew: true, awardedPercentOfAverage: 24 }, setAside: ["customer"] }],
        [DECLINED_FIRM, { standing: { bidsMany: false, awardedFew: false, awardedPercentOfAverage: 131 }, setAside: ["declined", "few-recommendable", "excluded-area"] }],
        [QUIET_FIRM, { standing: { bidsMany: false, awardedFew: false, awardedPercentOfAverage: 0 }, setAside: ["inactive"] }],
      ]);
      const asked = wire.parse(toFirmListResponse(view, { recommendableBids: true }));
      expect(asked.countedHighBidFloorMultiplier).toBe("1.2000");
      expect([asked.rule?.recommendableShareBelow, asked.firms[1]?.setAside])
        .toEqual([{ value: "0.300000", unit: "ratio" }, ["declined", "few-recommendable", "excluded-area"]]);
      // 묻지 않은 요청에는 옛 화면이 모르는 key와 까닭이 없다.
      const notAsked = wire.parse(toFirmListResponse(view, { recommendableBids: false }));
      expect(JSON.stringify(notAsked)).not.toMatch(/recommendable/);
      expect(notAsked.firms[1]?.setAside).toEqual(["declined", "excluded-area"]);

      // 체험 계정이 든 자리는 고객의 자리가 아니다(ADR 0159).
      await owner.unsafe(`with trial as (insert into app.workspace (name, kind) values ('고객 화면 점검', 'trial') returning workspace_id)
        insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
        select workspace_id, ${GIMHAE}, ${MEAT}, '${FIRST}', ${operator.principalId} from trial`);
      expect((await run(later.list.read())).firms[0]?.placement.setAside).toEqual(["customer"]);
      // 계정이 든 자리에만 넣는 업체는 지역을 빼지 않아도 까닭이 남는다. 뺀 자리는 세지 않는다.
      await owner.unsafe(`insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
        values (${customer.workspaceId}, ${GIMHAE}, ${MEAT}, '${FIRST}', ${operator.principalId})`);
      expect((await run(later.list.read())).firms[0]?.placement.setAside).toEqual(["customer", "occupied-seat"]);
      await owner.unsafe(`update app.account_seat set removed_at = '${LATER}', removed_by_principal_id = ${operator.principalId} where workspace_id = ${customer.workspaceId}`);
      expect((await run(later.list.read())).firms[0]?.placement.setAside).toEqual(["customer"]);

      // 시군구로 나누는 도의 전체는 자리가 아니다. 거절하면 앞 기준이 그대로 지금 값이다.
      expect(await failure(later.rules.set({ rule: { ...rule, excludedAreaCodeValueIds: [GYEONGNAM] }, actorPrincipalId: operator.principalId })))
        .toBeInstanceOf(ExcludedAreaNotSelectable);
      const stored = await owner.unsafe(`select changed_by_principal_id::text as actor from app.operator_firm_list_rule_change`);
      expect(stored.map((row) => row.actor)).toEqual([operator.principalId.toString(), operator.principalId.toString()]);
    });
  }, 120_000);
});
