// docker PostgreSQL이 필요한 통합 시험이다. 사업장마다 드는 지역을 고르는 SQL을 API 역할로 확인한다 — 같은 수로 가장 많이 넣은 지역, 시군구로 나누는
// 시도의 `전체` 제외, 시도 하나를 한 자리로 세기, 여러 시도를 함께 연 공고, 고른 지역, 창 밖·물린 build·뺀 사업장 제외, 업체 둘로 이어지는 번호, 활성 build 없음,
// 이용 중인 고객만 세기(#1435, ADR 0146 결정 7).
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
const BUSAN_ALL = 9_200n;
const BUSAN_GU = 9_201n;
const SEJONG_ALL = 9_300n;
const SEJONG_CITY = 9_301n;
const OLD_GWANGJU_ALL = 9_400n;
const GWANGJU_EAST = 9_501n;
const GWANGJU_WEST = 9_502n;
const SEOUL_ALL = 9_600n;
const GYEONGGI_ALL = 9_700n;
const GYEONGGI_CITY = 9_701n;
const OTHER_SCHEME = 9_901n;

/** 검증번호만 맞춘 합성 번호다. `unlinked`는 원천에 없고, `doubled`는 원천이 하이픈 없는 꼴과 있는 꼴로 따로 관측해 업체 둘로 이어진다. */
const NUMBERS = {
  one: "9000000016", two: "9000000020", three: "9000000108", unlinked: "9000000113", busan: "9000000035", gwangju: "9000000049", doubled: "9000000054",
  gyeonggi: "9000000068",
} as const;

/**
 * 업체 71은 김해에 셋, 창원에 하나, 경남 전체에 넷 넣었다. 경남 전체 공고가 가장 많아도 시군구를 말하지 않으므로 김해다.
 * 업체 72는 김해와 창원에 하나씩 넣었고 창 밖 공고와 물린 build의 공고는 김해에 있다.
 * 업체 73은 경남 전체 공고에만 넣었다. 업체 74는 부산 전체에 셋, 부산의 구에 하나, 옛 광주 전체에 다섯 넣었다. 부산은 구를 연 공고까지 부산 하나로 세고,
 * 옛 광주 전체는 자리로 세지 않는다. 업체 78은 서울 전체와 경기 전체를 함께 연 공고에 셋, 경기의 시에 하나 넣었다. 서울 자리가 아니라 그 시다. 업체 75는 광주 두 구를 나란히 연 공고 하나에 넣었다. 업체 76과 77은 같은 번호의 두 표기다.
 * 물린 지역 build는 업체 71의 공고 셋을 창원으로 적었다.
 */
const seed = `
  insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
  overriding system value
  values (7680, 'eat:eligibility-area', 'eat', 'immutable', 'open'), (7990, 'eat:auction-location-sido', 'eat', 'immutable', 'open'),
         (7500, 'eat:business-number', 'eat', 'source-versioned', 'observed');
  insert into core.code_value (code_value_id, code_scheme_id, code)
  overriding system value
  values (${GYEONGNAM_ALL}, 7680, '15000'), (${GIMHAE}, 7680, '15653'), (${CHANGWON}, 7680, '15714'), (${SEJONG_ALL}, 7680, '17000'),
         (${SEJONG_CITY}, 7680, '17718'), (${BUSAN_ALL}, 7680, '02000'), (${BUSAN_GU}, 7680, '02100'), (${OLD_GWANGJU_ALL}, 7680, '05000'),
         (${GWANGJU_EAST}, 7680, '18101'), (${GWANGJU_WEST}, 7680, '18102'),
         (${SEOUL_ALL}, 7680, '01000'), (${GYEONGGI_ALL}, 7680, '08000'), (${GYEONGGI_CITY}, 7680, '08709'),
         (${OTHER_SCHEME}, 7990, '15653'),
         (7501, 7500, '${NUMBERS.one}'), (7502, 7500, '${NUMBERS.two}'), (7503, 7500, '${NUMBERS.three}'),
         (7504, 7500, '${NUMBERS.busan}'), (7505, 7500, '${NUMBERS.gwangju}'), (7506, 7500, '${NUMBERS.doubled}'),
         (7508, 7500, '${NUMBERS.gyeonggi}'),
         (7507, 7500, '${NUMBERS.doubled.slice(0, 3)}-${NUMBERS.doubled.slice(3, 5)}-${NUMBERS.doubled.slice(5)}');
  insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id)
  overriding system value values (71, 'company', 7501), (72, 'company', 7502), (73, 'company', 7503),
         (74, 'company', 7504), (75, 'company', 7505), (76, 'company', 7506), (77, 'company', 7507), (78, 'company', 7508);
  insert into ingest.source_release (source_release_id, source, release_name, status, as_of)
  values ('${RELEASE}', 'eat-1435', 'release-1435', 'planned', '2026-12-24T03:00:00Z');
  insert into mart.build (build_id, mart_name, source_release_id, calc_version, builder_version, region_scheme, status, as_of, started_at)
  overriding system value
  values (1434, 'firm_round_entry', '${RELEASE}', 'firm-round-0', '${"b".repeat(40)}', null, 'building', '2026-12-23T03:00:00Z', '2026-12-23T03:00:00Z'),
         (1435, 'firm_round_entry', '${RELEASE}', 'firm-round-1', '${"b".repeat(40)}', null, 'building', '2026-12-24T03:00:00Z', '2026-12-24T03:00:00Z'),
         (1433, 'eligibility_round', '${RELEASE}', 'eligibility-round-0', '${"a".repeat(40)}', 'eat:eligibility-area', 'building',
            '2026-12-23T03:00:00Z', '2026-12-23T03:00:00Z'),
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
      (1435, 73, '2026-12-05T05:00:00Z', 5),
      (1435, 74, '2026-12-01T06:00:00Z', 11), (1435, 74, '2026-12-02T06:00:00Z', 12), (1435, 74, '2026-12-03T06:00:00Z', 13),
      (1435, 74, '2026-12-04T06:00:00Z', 14), (1435, 74, '2026-08-01T06:00:00Z', 15), (1435, 74, '2026-08-02T06:00:00Z', 16),
      (1435, 74, '2026-08-03T06:00:00Z', 17), (1435, 74, '2026-08-04T06:00:00Z', 18),
      (1435, 74, '2026-08-05T06:00:00Z', 20),
      (1435, 78, '2026-12-01T08:00:00Z', 21), (1435, 78, '2026-12-02T08:00:00Z', 22), (1435, 78, '2026-12-03T08:00:00Z', 23),
      (1435, 78, '2026-12-04T08:00:00Z', 24),
      (1435, 75, '2026-12-01T07:00:00Z', 19), (1435, 76, '2026-12-01T05:00:00Z', 1), (1435, 77, '2026-12-01T05:00:00Z', 1)) as entry (build_id, party, opened_at, attempt);
  insert into mart.eligibility_round
    (build_id, auction_attempt_id, eligibility_area_code_value_id, opened_at, organization_id, result, joint_area, whole_sido)
  select round_row.build_id, round_row.attempt, round_row.area, '2026-12-01T05:00:00Z', 41, 'not-awarded',
         count(*) over (partition by round_row.build_id, round_row.attempt) > 1,
         round_row.area in (${GYEONGNAM_ALL}, ${BUSAN_ALL}, ${OLD_GWANGJU_ALL}, ${SEOUL_ALL}, ${GYEONGGI_ALL})
    from (values (1436, 1, ${GIMHAE}), (1436, 2, ${GIMHAE}), (1436, 3, ${GIMHAE}), (1436, 4, ${CHANGWON}), (1436, 5, ${GYEONGNAM_ALL}),
                 (1436, 6, ${GYEONGNAM_ALL}), (1436, 7, ${GYEONGNAM_ALL}), (1436, 8, ${GYEONGNAM_ALL}), (1436, 9, ${GIMHAE}),
                 (1436, 11, ${BUSAN_ALL}), (1436, 12, ${BUSAN_ALL}), (1436, 13, ${BUSAN_ALL}), (1436, 14, ${BUSAN_GU}),
                 (1436, 15, ${OLD_GWANGJU_ALL}), (1436, 16, ${OLD_GWANGJU_ALL}), (1436, 17, ${OLD_GWANGJU_ALL}), (1436, 18, ${OLD_GWANGJU_ALL}),
                 (1436, 20, ${OLD_GWANGJU_ALL}), (1436, 24, ${GYEONGGI_CITY}),
                 (1436, 21, ${SEOUL_ALL}), (1436, 21, ${GYEONGGI_ALL}), (1436, 22, ${SEOUL_ALL}), (1436, 22, ${GYEONGGI_ALL}),
                 (1436, 23, ${SEOUL_ALL}), (1436, 23, ${GYEONGGI_ALL}),
                 (1436, 19, ${GWANGJU_EAST}), (1436, 19, ${GWANGJU_WEST}),
                 (1433, 1, ${CHANGWON}), (1433, 2, ${CHANGWON}), (1433, 3, ${CHANGWON})) as round_row (build_id, attempt, area);
  update mart.build set status = 'verified', computed_at = as_of + interval '5 minutes', row_count = 1 where build_id in (1433, 1434);
  update mart.build set status = 'active', activated_at = as_of + interval '6 minutes' where build_id in (1433, 1434);
  update mart.build set status = 'superseded', superseded_at = as_of + interval '1 day' where build_id in (1433, 1434);
  update mart.build set status = 'verified', computed_at = as_of + interval '5 minutes', row_count = 28 where build_id = 1435;
  update mart.build set status = 'verified', computed_at = as_of + interval '5 minutes', row_count = 27 where build_id = 1436;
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
        // 다른 체계의 같은 코드 글자와 경남 전체는 자리로 세지 않는다. 세종은 시군구 코드를 골라도 세종 하나에 한 번만 센다.
        { number: NUMBERS.three, chosen: [OTHER_SCHEME, GYEONGNAM_ALL, SEJONG_ALL, SEJONG_CITY] },
        { number: NUMBERS.unlinked, chosen: [GYEONGNAM_ALL] },
        { number: NUMBERS.one, revoked: true },
      ]);
      // 다른 고객이 같은 번호를 또 등록했다. 사업장 수도 넣은 공고 수도 두 배가 되지 않는다.
      const third = await customer(owner, RUNNING, [{ number: NUMBERS.one }]);
      const view = await run(subject(api).list());

      expect(view.areas.map((row) => [row.area.code, row.customerBusinessCount, row.businesses.map(({ business, source, areas }) =>
        [business.registeredBusinessId, source, areas.map((entry) => [entry.area.code, entry.noticeCount])])])).toEqual([
        ["15653", 2, [
          [first.registered[0], "most-bid", [["15653", 3]]],
          [first.registered[1], "most-bid", [["15653", 1], ["15714", 1]]],
          [third.registered[0], "most-bid", [["15653", 3]]],
        ]],
        ["15714", 1, [[first.registered[1], "most-bid", [["15653", 1], ["15714", 1]]]]],
        ["17000", 1, [[second.registered[0], "operator", [["17000", null]]]]],
      ]);
      expect(view.unknownAreaBusinesses.map(({ business }) => business.registeredBusinessId)).toEqual([second.registered[1]]);
      // 넣은 공고 수에는 시도 전체 공고도 든다.
      expect(view.areas[0]!.businesses.map(({ business }) => business.noticeCount)).toEqual([8, 2, 8]);
      expect(view.areas[0]!.area).toEqual({ codeValueId: GIMHAE, code: "15653", scheme: "eat:eligibility-area", label: null });
      expect(view.basis.firmRoundLineage).toMatchObject({ buildId: 1435n });
      expect(view.basis.eligibilityRoundLineage).toMatchObject({ buildId: 1436n });
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);

  test("시도 하나가 한 자리인 시도는 구를 연 공고까지 모으되 다른 시도와 함께 연 공고는 세지 않고, 번호가 업체 둘로 이어지면 공고 수를 모른다고 한다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      const only = await customer(owner, RUNNING, [
        { number: NUMBERS.busan },
        { number: NUMBERS.gwangju },
        { number: NUMBERS.doubled },
        { number: NUMBERS.unlinked, chosen: [OLD_GWANGJU_ALL] },
        { number: NUMBERS.gyeonggi },
      ]);
      const view = await run(subject(api).list());
      expect(view.areas.map((row) => [row.area.code, row.businesses.map((placed) => [placed.business.registeredBusinessId, placed.areaNoticeCount])])).toEqual([
        ["02000", [[only.registered[0], 4]]],
        ["08709", [[only.registered[4], 1]]],
        ["18101", [[only.registered[1], 1]]],
        ["18102", [[only.registered[1], 1]]],
      ]);
      expect(view.unknownAreaBusinesses.map(({ business, source }) => [business.registeredBusinessId, source, business.label, business.noticeCount])).toEqual([
        [only.registered[2], "unknown", null, null],
        [only.registered[3], "unknown", null, null],
      ]);
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);

  test("활성 build가 없으면 고른 지역으로 세고, 넣은 공고 수를 0이 아니라 모름으로 준다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      await owner.unsafe("update mart.build set status = 'superseded', superseded_at = as_of + interval '1 day' where status = 'active'");
      const only = await customer(owner, RUNNING, [{ number: NUMBERS.one, chosen: [CHANGWON] }, { number: NUMBERS.two }]);
      const view = await run(subject(api).list());
      expect(view.areas.map((row) => [row.area.code, row.businesses.map(({ business, source }) => [business.registeredBusinessId, source, business.noticeCount])]))
        .toEqual([["15714", [[only.registered[0], "operator", null]]]]);
      expect(view.unknownAreaBusinesses.map(({ business }) => [business.registeredBusinessId, business.noticeCount])).toEqual([[only.registered[1], null]]);
      expect([view.basis.firmRoundLineage, view.basis.eligibilityRoundLineage]).toEqual([null, null]);
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);

  test("만료된 고객과 아직 켜지 않은 고객은 세지 않지만, 그 고객 한 명을 물으면 지역마다 이용 중인 고객 수를 준다", async () => {
    await areaDatabase.withDatabase(async ({ api, owner }) => {
      await customer(owner, RUNNING, [{ number: NUMBERS.one }]);
      const ended = await customer(owner, ENDED, [{ number: NUMBERS.unlinked, chosen: [GIMHAE] }]);
      const fresh = await customer(owner, null, [{ number: NUMBERS.two }, { number: NUMBERS.unlinked }, { number: NUMBERS.one }]);
      const target = subject(api);

      expect((await run(target.list())).areas.map((row) => [row.area.code, row.customerBusinessCount])).toEqual([["15653", 1]]);
      const counts = async (workspaceId: bigint) => (await run(target.forCustomer(workspaceId))).businesses.map((row) =>
        [row.source, row.noticeCount, row.areas.map((entry) => [entry.area.code, entry.noticeCount, entry.customerBusinessCount, entry.capacity, entry.countsThisBusiness])]);
      expect(await counts(ended.workspaceId)).toEqual([["operator", null, [["15653", null, 1, 5, false]]]]);
      // 마지막 번호는 이용 중인 고객이 이미 등록해 그 수에 들어 있다.
      expect(await counts(fresh.workspaceId)).toEqual([
        ["most-bid", 2, [["15653", 1, 1, 5, false], ["15714", 1, 0, 5, false]]],
        ["unknown", null, []],
        ["most-bid", 8, [["15653", 3, 1, 5, true]]],
      ]);
      expect(await run(Effect.flip(target.forCustomer(999_999n)))).toMatchObject({ code: "NOT_FOUND" });
    });
    await areaDatabase.expectOwnedContainersCleanedUp();
  }, 120_000);
});
