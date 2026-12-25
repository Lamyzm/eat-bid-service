// docker PostgreSQL이 필요한 통합 시험이다. 사업장마다 드는 지역을 고르는 SQL을 API 역할로 확인한다 — 같은 수로 가장 많이 넣은 지역, 시도 `전체` 코드
// 제외와 시군구가 없는 시도의 예외, 고른 지역, 창 밖·물린 build·뺀 사업장 제외, 이용 중인 고객만 세기(#1435, ADR 0146 결정 7).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { fixedClock, Temporal } from "@eatbid/domain";

import { disposableDatabase, type DisposableDatabase } from "../../../../../fixtures/disposable-database.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import type { AccountDatabase } from "../../../account/infrastructure/drizzle/account-sql";
import { DrizzleOperatorTaskReader } from "../../../account/infrastructure/drizzle/drizzle-operator-task-reader";
import { DrizzlePassTaskReader } from "../../../entitlement/infrastructure/drizzle/drizzle-pass-task-reader";
import type { SeatAssignmentDatabase } from "../../../entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { CountAreaCustomers } from "../application/count-area-customers";
import { DrizzleAreaCapacityStore } from "../infrastructure/drizzle/drizzle-area-capacity-store";
import { DrizzleAreaCustomerReader } from "../infrastructure/drizzle/drizzle-area-customer-reader";

const NOW = "2026-12-25T04:00:00Z";
const RELEASE = "00000000-0000-4000-9000-000000001435";
const GYEONGNAM_ALL = 9_100n;
const GIMHAE = 9_101n;
const CHANGWON = 9_102n;
const SEJONG_ALL = 9_300n;
const OTHER_SCHEME = 9_901n;

/** 검증번호만 맞춘 합성 번호다. 업체 72까지가 원천에서 이어지고 `unlinked`는 이어지지 않는다. */
const NUMBERS = { one: "9000000016", two: "9000000020", three: "9000000108", unlinked: "9000000113" } as const;

/**
 * 업체 71은 김해에 셋, 창원에 하나, 경남 전체에 넷 넣었다. 경남 전체 공고가 가장 많아도 시군구를 말하지 않으므로 김해다.
 * 업체 72는 김해와 창원에 하나씩 넣었고 창 밖 공고와 물린 build의 공고는 김해에 있다.
 * 업체 73은 경남 전체 공고에만 넣었다.
 */
const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7680, 'eat:eligibility-area', 'eat', 'immutable', 'open'), (7990, 'eat:auction-location-sido', 'eat', 'immutable', 'open'),
         (7500, 'eat:business-number', 'eat', 'source-versioned', 'observed');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM_ALL}, 7680, '15000'), (${GIMHAE}, 7680, '15653'), (${CHANGWON}, 7680, '15714'), (${SEJONG_ALL}, 7680, '17000'),
         (${OTHER_SCHEME}, 7990, '15653'),
         (7501, 7500, '${NUMBERS.one}'), (7502, 7500, '${NUMBERS.two}'), (7503, 7500, '${NUMBERS.three}');
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id)
  overriding system value values (71, 'company', 7501), (72, 'company', 7502), (73, 'company', 7503);
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE}', 'eat-1435', 'release-1435', 'planned', '2026-12-24T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1434, 'firm_round_entry', '${RELEASE}', 'firm-round-0', '${"b".repeat(40)}', null, 'building', '2026-12-23T03:00:00Z', '2026-12-23T03:00:00Z'),
         (1435, 'firm_round_entry', '${RELEASE}', 'firm-round-1', '${"b".repeat(40)}', null, 'building', '2026-12-24T03:00:00Z', '2026-12-24T03:00:00Z'),
         (1436, 'eligibility_round', '${RELEASE}', 'eligibility-round-1', '${"a".repeat(40)}', 'eat:eligibility-area', 'building',
            '2026-12-24T03:00:00Z', '2026-12-24T03:00:00Z');
  insert into mart.firm_round_entry
    (build_id, supplier_party_id, opened_at, auction_attempt_id, organization_id, roster_size, submission_count, result, winner_supplier_party_id)
  select entry.build_id, entry.party, entry.opened_at::timestamptz, entry.attempt, 41, 5, 1, 'not-awarded', null
    from (values
      (1435, 71, '2026-12-01T05:00:00Z', 1), (1435, 71, '2026-12-02T05:00:00Z', 2), (1435, 71, '2026-12-03T05:00:00Z', 3),
      (1435, 71, '2026-12-04T05:00:00Z', 4), (1435, 71, '2026-12-05T05:00:00Z', 5), (1435, 71, '2026-12-06T05:00:00Z', 6),
      (1435, 71, '2026-12-07T05:00:00Z', 7), (1435, 71, '2026-12-08T05:00:00Z', 8),
      (1435, 72, '2026-12-01T05:00:00Z', 1), (1435, 72, '2026-12-04T05:00:00Z', 4),
      (1435, 72, '2025-12-31T14:59:59Z', 9), (1434, 72, '2026-12-02T05:00:00Z', 2),
      (1435, 73, '2026-12-05T05:00:00Z', 5)) as entry (build_id, party, opened_at, attempt);
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
  select 1436, round_row.attempt, round_row.area, '2026-12-01T05:00:00Z', 41, 'not-awarded', false, round_row.area = ${GYEONGNAM_ALL}
    from (values (1, ${GIMHAE}), (2, ${GIMHAE}), (3, ${GIMHAE}), (4, ${CHANGWON}), (5, ${GYEONGNAM_ALL}), (6, ${GYEONGNAM_ALL}),
                 (7, ${GYEONGNAM_ALL}), (8, ${GYEONGNAM_ALL}), (9, ${GIMHAE})) as round_row (attempt, area);
  update mart.build set status = 'verified', computed_at = as_of + interval '5 minutes', row_count = 1 where build_id = 1434;
  update mart.build set status = 'active', activated_at = as_of + interval '6 minutes' where build_id = 1434;
  update mart.build set status = 'superseded', superseded_at = as_of + interval '1 day' where build_id = 1434;
  update mart.build set status = 'verified', computed_at = as_of + interval '5 minutes', row_count = 12 where build_id = 1435;
  update mart.build set status = 'verified', computed_at = as_of + interval '5 minutes', row_count = 9 where build_id = 1436;
  update mart.build set status = 'active', activated_at = as_of + interval '6 minutes' where build_id in (1435, 1436);
`;

const areaDatabase = disposableDatabase({
  task: "issue1435-area-customers",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

type Owner = DisposableDatabase["owner"];

interface SeededBusiness {
  readonly number: string;
  readonly chosen?: readonly bigint[];
  readonly revoked?: boolean;
}

/** 계정 하나와 그 사업장이다. `endsAt`이 없으면 이용권이 없는 계정이다. */
async function customer(owner: Owner, endsAt: string | null, businesses: readonly SeededBusiness[]) {
  const [workspace] = await owner<{ id: string }[]>`
    insert into app.workspace (name) values ('내 워크스페이스') returning workspace_id::text as id`;
  const [principal] = await owner<{ id: string }[]>`insert into app.principal default values returning principal_id::text as id`;
  const workspaceId = workspace!.id;
  const principalId = principal!.id;
  await owner`insert into app.workspace_membership (workspace_id, principal_id, role) values (${workspaceId}, ${principalId}, 'owner')`;
  if (endsAt !== null) {
    await owner`
      insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_at)
      values (${workspaceId}, '2026-11-01T00:00:00Z', ${endsAt}, 'payment', '2026-11-01T00:00:00Z')`;
  }
  const registered: bigint[] = [];
  for (const [index, business] of businesses.entries()) {
    const registeredAt = `2026-11-0${index + 1}T00:00:00Z`;
    const [row] = await owner<{ id: string }[]>`
      insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at, revoked_at)
      values (${workspaceId}, ${business.number}, ${principalId}, ${registeredAt}, ${business.revoked === true ? "2026-11-20T00:00:00Z" : null})
      returning registered_business_id::text as id`;
    registered.push(BigInt(row!.id));
    for (const area of business.chosen ?? []) {
      await owner`
        insert into app.registered_business_eligibility_area (registered_business_id, eligibility_area_code_value_id, set_by_principal_id)
        values (${row!.id}, ${area.toString()}, ${principalId})`;
    }
  }
  return { workspaceId: BigInt(workspaceId), registered };
}

function subject(api: DisposableDatabase["api"]) {
  const database = drizzle({ client: api });
  const snapshot = createUnitOfWork({
    transaction: (work) => database.transaction((transaction) => work(transaction), { isolationLevel: "repeatable read", accessMode: "read only" }),
  });
  return new CountAreaCustomers(
    snapshot, new DrizzleAreaCustomerReader(), new DrizzleAreaCapacityStore(),
    new DrizzleOperatorTaskReader(database as unknown as AccountDatabase),
    new DrizzlePassTaskReader(database as unknown as SeatAssignmentDatabase),
    fixedClock(Temporal.Instant.from(NOW)),
  );
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);
const RUNNING = "2027-01-31T15:00:00Z";
const ENDED = "2026-12-20T15:00:00Z";

describe("지역별 고객 사업장 PostgreSQL 읽기(#1435)", () => {
  test("가장 많이 넣은 시군구에 세고, 같은 수면 모두에 세며, 전체 공고에만 넣었거나 기록이 없으면 고른 지역에 센다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      const first = await customer(owner, RUNNING, [
        // 지난 투찰이 있으면 고른 지역은 쓰지 않는다.
        { number: NUMBERS.one, chosen: [CHANGWON] },
        { number: NUMBERS.two },
      ]);
      const second = await customer(owner, RUNNING, [
        // 다른 체계의 같은 코드 글자와 경남 전체는 자리로 세지 않는다. 시군구로 나뉘지 않은 시도의 전체는 그 지역이다.
        { number: NUMBERS.three, chosen: [OTHER_SCHEME, GYEONGNAM_ALL, SEJONG_ALL] },
        { number: NUMBERS.unlinked, chosen: [GYEONGNAM_ALL] },
        { number: NUMBERS.one, revoked: true },
      ]);
      const view = await run(subject(api).list());

      expect(view.areas.map((row) => [row.area.code, row.customerBusinessCount, row.businesses.map(({ business, source, areas }) =>
        [business.registeredBusinessId, source, areas.map((entry) => [entry.area.code, entry.noticeCount])])])).toEqual([
        ["15653", 2, [
          [first.registered[0], "past-bids", [["15653", 3]]],
          [first.registered[1], "past-bids", [["15653", 1], ["15714", 1]]],
        ]],
        ["15714", 1, [[first.registered[1], "past-bids", [["15653", 1], ["15714", 1]]]]],
        ["17000", 1, [[second.registered[0], "operator", [["17000", null]]]]],
      ]);
      expect(view.unknownAreaBusinesses.map(({ business }) => business.registeredBusinessId)).toEqual([second.registered[1]]);
      // 넣은 공고 수에는 시도 전체 공고도 든다.
      expect(view.areas[0]!.businesses[0]!.business.noticeCount).toBe(8);
      expect(view.areas[0]!.area).toEqual({ codeValueId: GIMHAE, code: "15653", scheme: "eat:eligibility-area", label: null });
      expect(view.basis.firmRoundLineage).toMatchObject({ buildId: 1435n });
      expect(view.basis.eligibilityRoundLineage).toMatchObject({ buildId: 1436n });
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);

  test("만료된 고객과 아직 켜지 않은 고객은 세지 않지만, 그 고객 한 명을 물으면 지역마다 이용 중인 고객 수를 준다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      await customer(owner, RUNNING, [{ number: NUMBERS.one }]);
      const ended = await customer(owner, ENDED, [{ number: NUMBERS.unlinked, chosen: [GIMHAE] }]);
      const fresh = await customer(owner, null, [{ number: NUMBERS.two }, { number: NUMBERS.unlinked }]);
      const target = subject(api);

      expect((await run(target.list())).areas.map((row) => [row.area.code, row.customerBusinessCount])).toEqual([["15653", 1]]);
      const counts = async (workspaceId: bigint) => (await run(target.forCustomer(workspaceId))).businesses.map((row) =>
        [row.source, row.noticeCount, row.areas.map((entry) => [entry.area.code, entry.noticeCount, entry.customerBusinessCount, entry.capacity])]);
      expect(await counts(ended.workspaceId)).toEqual([["operator", 0, [["15653", null, 1, 5]]]]);
      expect(await counts(fresh.workspaceId)).toEqual([
        ["past-bids", 2, [["15653", 1, 1, 5], ["15714", 1, 0, 5]]],
        ["unset", 0, []],
      ]);
      expect(await run(Effect.flip(target.forCustomer(999_999n)))).toMatchObject({ code: "NOT_FOUND" });
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);
});
