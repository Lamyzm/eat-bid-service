import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { maxSameNumberCustomers } from "@eatbid/contracts";
import { Temporal, type Clock } from "@eatbid/domain";

import {
  linkedSupplierPartyId,
  observedBusinessNumber,
  observedBusinessNumberHyphenated,
  rivalSupplierPartyId,
  unobservedBusinessNumber,
  withAccountDatabase,
} from "../../fixtures/account.fixture";
import { AdministerAccountPasses } from "../modules/entitlement/application/administer-account-passes";
import { DrizzleAccountPassStore } from "../modules/entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import type { SeatAssignmentDatabase } from "../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { BrowseOperatorCustomers } from "../modules/account/application/browse-operator-customers";
import { OperatorCustomerChanges } from "../modules/account/application/operator-customer-changes";
import { RevokeOperatorCustomerBusiness } from "../modules/account/application/revoke-operator-customer-business";
import { DrizzleOperatorCustomerChangeStore } from "../modules/account/infrastructure/drizzle/drizzle-operator-customer-change-store";
import { DrizzleAccountRepository } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import type { AccountDatabase } from "../modules/account/infrastructure/drizzle/account-sql";
import { DrizzleOperatorCustomerReader } from "../modules/account/infrastructure/drizzle/drizzle-operator-customer-reader";

type Sql = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

class MovableClock implements Clock {
  constructor(private instant: Temporal.Instant) {}
  now(): Temporal.Instant {
    return this.instant;
  }
  set(value: string): void {
    this.instant = Temporal.Instant.from(value);
  }
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);

/** 로그인 메일까지 잇는 고객 하나를 만든다. 인증 표 행은 Better Auth가 만드는 모양 그대로다. */
async function customer(api: Sql, input: { readonly subject: string; readonly email: string; readonly createdAt: string }): Promise<bigint> {
  const [principal] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
  const principalId = String(principal!.id);
  await api.unsafe(`
    insert into app.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
    values ('${input.subject}', '사장님', '${input.email}', true, now(), now());
    insert into app.identity_subject (principal_id, provider, issuer, subject)
    values (${principalId}, 'better-auth', 'urn:eatbid:auth', '${input.subject}');
  `);
  const [workspace] = await api.unsafe(`
    insert into app.workspace (name, created_at) values ('내 워크스페이스', '${input.createdAt}') returning workspace_id::text as id
  `);
  const workspaceId = String(workspace!.id);
  await api.unsafe(`
    insert into app.workspace_membership (workspace_id, principal_id, role) values (${workspaceId}, ${principalId}, 'owner');
    insert into app.principal_default_workspace (principal_id, workspace_id) values (${principalId}, ${workspaceId});
  `);
  return BigInt(workspaceId);
}

async function register(api: Sql, workspaceId: bigint, businessNumber: string): Promise<void> {
  await api.unsafe(`
    insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
    select ${workspaceId}, '${businessNumber}', principal_id from app.workspace_membership where workspace_id = ${workspaceId} limit 1
  `);
}

async function operator(api: Sql): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
  return BigInt(String(row!.id));
}

function setup(api: Sql, clock: Clock) {
  const database = drizzle({ client: api as never });
  const browse = new BrowseOperatorCustomers(new DrizzleOperatorCustomerReader(database as unknown as AccountDatabase), clock);
  return {
    browse,
    revoke: new RevokeOperatorCustomerBusiness(new DrizzleAccountRepository(database as unknown as AccountDatabase), browse),
    changes: new OperatorCustomerChanges(new DrizzleOperatorCustomerChangeStore(database as unknown as AccountDatabase), clock),
    passes: new AdministerAccountPasses(new DrizzleAccountPassStore(database as unknown as SeatAssignmentDatabase), clock),
  };
}

const listing = { state: "all", changed: "all", sort: "number", page: 1 } as const;

const sameNumberIds = (business: { readonly sameNumberCustomers: readonly { readonly workspaceId: bigint }[] }) =>
  business.sameNumberCustomers.map((other) => other.workspaceId);

describe("운영자 고객 조회", () => {
  test("검색·상태 칩·정렬·이름 규칙·사업장 상태를 서버에서 정한다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-09T01:00:00Z"));
      const { browse, passes, revoke } = setup(api as unknown as Sql, clock);
      const sql = api as unknown as Sql;
      const operatorId = await operator(sql);

      // 고객 셋: 이용 중(값 받음), 만료 7일 전(같은 번호 사업장 있음), 이용권 없음(새 고객).
      const household = await customer(sql, { subject: "s-household", email: "user-a@example.com", createdAt: "2026-10-01T00:00:00Z" });
      const ending = await customer(sql, { subject: "s-ending", email: "ending@example.com", createdAt: "2026-11-01T00:00:00Z" });
      const fresh = await customer(sql, { subject: "s-fresh", email: "user-b@example.com", createdAt: "2026-12-08T00:00:00Z" });
      await register(sql, household, observedBusinessNumber);
      await register(sql, ending, unobservedBusinessNumber);
      await register(sql, fresh, unobservedBusinessNumber);

      await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: household, length: { kind: "months", months: 3 }, reason: "payment", payerName: "김여우비", memo: null }));
      await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: ending, length: { kind: "until", expiresOn: Temporal.PlainDate.from("2026-12-12") }, reason: "pilot", payerName: null, memo: "시범 첫 주" }));

      const all = await run(browse.list(listing));
      expect(all.total).toBe(3);
      expect(all.counts).toEqual({ all: 3, new: 1, active: 2, ending: 1, expired: 0, noValue: 1, over: 0, unobserved: 2, noArea: 2 });
      expect(all.items.map((item) => [item.workspaceId, item.pass.state, item.isNew])).toEqual([
        [household, "active", false],
        [ending, "ending", false],
        [fresh, "none", true],
      ]);
      const first = all.items[0]!;
      expect(first.loginEmails).toEqual(["user-a@example.com"]);
      expect(first.pass.payerName).toBe("김여우비");
      expect(first.pass.lastPass).toMatchObject({ months: 3, reason: "payment" });
      expect(first.pass.latestEvent?.kind).toBe("granted");
      // 오늘 발급한 줄은 오늘 안에 무를 수 있다(admin-area §7.1).
      expect(first.pass.latestEvent?.cancelableUntil?.toString()).toBe("2026-12-09T15:00:00Z");
      // 직접 고른 만료일로 준 줄은 한 번 누름 연장의 개월 수가 없다.
      expect(all.items[1]!.pass.lastPass?.months).toBeNull();
      // 업체를 못 찾은 사업장은 이용권이 있을 때만 값 못 받는 사업장으로 센다. 같은 번호는 값을 막지 않아 세지 않는다(#473).
      expect(all.items.map((item) => item.noValueBusinessCount)).toEqual([0, 1, 0]);

      // 검색: 입금자·메모·메일·사업자번호 앞자리·고객 번호.
      const ids = async (q: string) => (await run(browse.list({ ...listing, q }))).items.map((item) => item.workspaceId);
      expect(await ids("여우비")).toEqual([household]);
      expect(await ids("첫 주")).toEqual([ending]);
      expect(await ids("USER-B@")).toEqual([fresh]);
      expect(await ids(`${unobservedBusinessNumber.slice(0, 3)}-${unobservedBusinessNumber.slice(3, 5)}`)).toEqual([ending, fresh]);
      expect(await ids(String(fresh))).toEqual([fresh]);
      expect(await ids("100%")).toEqual([]);

      // 칩 거르기와 칩 수는 서로 갇히지 않는다.
      const endingOnly = await run(browse.list({ ...listing, state: "ending" }));
      expect(endingOnly.items.map((item) => item.workspaceId)).toEqual([ending]);
      expect(endingOnly.counts.all).toBe(3);
      expect((await run(browse.list({ ...listing, state: "no-value" }))).items.map((item) => item.workspaceId)).toEqual([ending]);
      // 투찰 기록을 못 찾은 사업장은 이용권이 없는 새 고객에게도 있다.
      expect((await run(browse.list({ ...listing, state: "unobserved" }))).items.map((item) => item.workspaceId)).toEqual([ending, fresh]);

      // 만료일 가까운 순: 새 고객 → 끝이 가까운 고객 → 먼 고객.
      expect((await run(browse.list({ ...listing, sort: "ends" }))).items.map((item) => item.workspaceId)).toEqual([fresh, ending, household]);
      expect((await run(browse.list({ ...listing, sort: "joined" }))).items.map((item) => item.workspaceId)).toEqual([fresh, ending, household]);

      // 최근 변경: 오늘 이용권 기록이 생긴 고객과 오늘 가입한 고객만.
      clock.set("2026-12-10T01:00:00Z");
      expect((await run(browse.list({ ...listing, changed: "today" }))).items).toEqual([]);
      expect((await run(browse.list({ ...listing, changed: "week" }))).items.map((item) => item.workspaceId)).toEqual([household, ending, fresh]);

      // 이름 규칙: 운영자 이름 → (상호 없음) 이름 없음. 공백만 넣으면 지운다.
      const named = await run(browse.rename(fresh, "  해들푸드 사용자 B  "));
      expect(named.name).toEqual({ kind: "operator", text: "해들푸드 사용자 B" });
      expect((await run(browse.list({ ...listing, sort: "name" }))).items[0]!.workspaceId).toBe(fresh);
      expect((await run(browse.rename(fresh, "   "))).name).toEqual({ kind: "unnamed" });

      // 고객 한 명: 같은 번호는 다른 고객 번호를 싣고 상태는 값 상태 그대로다, 이용권 없는 고객의 대조된 사업장은 이용권 상태가 원인이다.
      const freshView = await run(browse.get(fresh));
      expect(freshView.members.map((member) => member.email)).toEqual(["user-b@example.com"]);
      expect(freshView.businesses.map((business) => [business.status, sameNumberIds(business)])).toEqual([["unobserved", [ending]]]);
      const householdView = await run(browse.get(household));
      // 지정이 없으면 대표 사업장의 업체가 학습 업체다(ADR 0089 결정 4).
      expect(householdView.businesses.map((business) => [business.status, business.supplier.kind])).toEqual([["learned", "linked"]]);

      // 같은 번호 조치(#473): 다른 고객의 등록 번호로는 못 빼고, 그 고객의 사업장을 빼면 양쪽의 같은 번호 표지가 풀린다.
      const endingBusiness = (await run(browse.get(ending))).businesses[0]!.registeredBusinessId;
      const freshBusiness = freshView.businesses[0]!.registeredBusinessId;
      const wrong = await run(revoke.execute({ workspaceId: fresh, registeredBusinessId: endingBusiness, actorPrincipalId: operatorId }))
        .then(() => null, (error: unknown) => String(error));
      expect(wrong).toContain("Operator customer was not found");
      const afterRevoke = await run(revoke.execute({ workspaceId: fresh, registeredBusinessId: freshBusiness, actorPrincipalId: operatorId }));
      expect(afterRevoke.businesses).toEqual([]);
      expect((await run(browse.get(ending))).businesses.map(sameNumberIds)).toEqual([[]]);
      const again = await run(revoke.execute({ workspaceId: fresh, registeredBusinessId: freshBusiness, actorPrincipalId: operatorId }))
        .then(() => null, (error: unknown) => String(error));
      expect(again).toContain("Operator customer was not found");

      // 끝난 고객.
      clock.set("2026-12-20T01:00:00Z");
      const later = await run(browse.list(listing));
      expect(later.counts).toMatchObject({ active: 1, ending: 0, expired: 1, noValue: 0 });
      expect((await run(browse.get(ending))).pass.state).toBe("expired");

      // 없는 고객과 끝을 넘은 쪽.
      // bun의 `expect().rejects`는 멈출 수 있어 실패를 값으로 받는다.
      const missing = await run(browse.get(9_999n)).then(() => null, (error: unknown) => String(error));
      expect(missing).toContain("Operator customer was not found");
      const beyond = await run(browse.list({ ...listing, page: 9 }));
      expect(beyond.items).toEqual([]);
      expect(beyond.total).toBe(3);
    });
  }, 180_000);

  test("만료일 순은 신청이 늦은 새 고객, 최근에 만료된 고객, 만료일이 가까운 고객, 이용권 없는 나머지 차례다(#1445)", async () => {
    await withAccountDatabase(async ({ api }) => {
      const sql = api as unknown as Sql;
      const clock = new MovableClock(Temporal.Instant.from("2026-12-01T01:00:00Z"));
      const { browse, passes } = setup(sql, clock);
      const operatorId = await operator(sql);
      const ids = new Map<string, bigint>();
      // 번호 차례가 답과 겹치지 않게 섞어 만든다.
      for (const [name, createdAt] of [["끝이 먼 고객", "2026-10-01"], ["오래전 만료", "2026-10-02"], ["먼저 신청", "2026-12-05"], ["확인한 고객", "2026-12-06"],
        ["끝이 가까운 고객", "2026-10-03"], ["방금 만료", "2026-10-04"], ["나중 신청", "2026-12-07"]] as const) {
        ids.set(name, await customer(sql, { subject: `s-order-${ids.size}`, email: `order${ids.size}@example.com`, createdAt: `${createdAt}T00:00:00Z` }));
      }
      const id = (name: string) => ids.get(name)!;
      // 새 고객은 사업장을 등록한 고객이다. 가입만 한 고객은 새 고객 줄에 들지 않는다.
      for (const name of ["먼저 신청", "나중 신청", "확인한 고객"]) await register(sql, id(name), unobservedBusinessNumber);
      for (const [name, expiresOn] of [["끝이 먼 고객", "2027-06-01"], ["오래전 만료", "2026-12-03"], ["끝이 가까운 고객", "2026-12-20"], ["방금 만료", "2026-12-08"]] as const) {
        await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: id(name), length: { kind: "until", expiresOn: Temporal.PlainDate.from(expiresOn) }, reason: "payment", payerName: null, memo: null }));
      }
      await sql.unsafe(`update app.workspace set new_customer_dismissed_at = '2026-12-07T00:00:00Z', new_customer_dismissed_by_principal_id = ${operatorId} where workspace_id = ${id("확인한 고객")}`);

      clock.set("2026-12-10T01:00:00Z");
      const listed = (await run(browse.list({ ...listing, sort: "ends" }))).items.map((item) => [...ids].find(([, workspaceId]) => workspaceId === item.workspaceId)?.[0]);
      expect(listed).toEqual(["나중 신청", "먼저 신청", "방금 만료", "오래전 만료", "끝이 가까운 고객", "끝이 먼 고객", "확인한 고객"]);
    });
  }, 180_000);

  test("같은 번호를 상한보다 많은 고객이 등록해도 계약이 받는 수까지만 싣는다(#1445)", async () => {
    await withAccountDatabase(async ({ api }) => {
      const sql = api as unknown as Sql;
      const { browse } = setup(sql, new MovableClock(Temporal.Instant.from("2026-12-25T04:00:00Z")));
      const workspaceId = await customer(sql, { subject: "s-same", email: "same@example.com", createdAt: "2026-12-01T00:00:00Z" });
      await register(sql, workspaceId, unobservedBusinessNumber);
      for (let index = 0; index <= maxSameNumberCustomers; index += 1) {
        const other = await customer(sql, { subject: `s-same-${index}`, email: `same${index}@example.com`, createdAt: "2026-12-02T00:00:00Z" });
        await register(sql, other, unobservedBusinessNumber);
      }
      const [first] = (await run(browse.list(listing))).items;
      expect(first!.workspaceId).toBe(workspaceId);
      expect(first!.businesses[0]!.sameNumberCustomers).toHaveLength(maxSameNumberCustomers);
      expect((await run(browse.get(workspaceId))).businesses[0]!.sameNumberCustomers).toHaveLength(maxSameNumberCustomers);
    });
  }, 180_000);

  test("칸 초과는 정한 칸 수보다 많이 등록한 고객이고, 칸 수는 가장 나중에 정한 값이며, 정하지 않은 고객은 들지 않는다(#1445)", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const { browse } = setup(api as unknown as Sql, new MovableClock(Temporal.Instant.from("2026-12-25T04:00:00Z")));
      const sql = api as unknown as Sql;
      const operatorId = await operator(sql);
      const customers: bigint[] = [];
      for (const [index, numbers] of [[observedBusinessNumber, unobservedBusinessNumber], [observedBusinessNumber], [observedBusinessNumber, unobservedBusinessNumber]].entries()) {
        const workspaceId = await customer(sql, { subject: `s-slots-${index}`, email: `slots${index}@example.com`, createdAt: "2026-12-01T00:00:00Z" });
        for (const number of numbers) await register(sql, workspaceId, number);
        customers.push(workspaceId);
      }
      const [over, full, undecided] = customers as [bigint, bigint, bigint];
      await sql.unsafe(`
        insert into app.account_business_slot_change (workspace_id, slots, changed_at, changed_by_principal_id)
        values (${over}, 5, '2026-12-02T00:00:00Z', ${operatorId}), (${over}, 1, '2026-12-03T00:00:00Z', ${operatorId}),
               (${full}, 1, '2026-12-02T00:00:00Z', ${operatorId});
      `);

      const all = await run(browse.list(listing));
      expect(all.items.map((item) => [item.workspaceId, item.businessCount, item.businessSlots])).toEqual([[over, 2, 1], [full, 1, 1], [undecided, 2, null]]);
      // 목록 줄의 사업장은 등록 차례이고, 같은 번호인 다른 고객과 명단에서 못 찾은 사업장이 함께 보인다.
      expect(all.items.map((item) => item.businesses.map((business) => [business.businessNumber, business.supplier.kind, sameNumberIds(business)]))).toEqual([
        [[observedBusinessNumber, "linked", [full, undecided]], [unobservedBusinessNumber, "unobserved", [undecided]]],
        [[observedBusinessNumber, "linked", [over, undecided]]],
        [[observedBusinessNumber, "linked", [over, full]], [unobservedBusinessNumber, "unobserved", [over]]],
      ]);
      expect(all.counts).toMatchObject({ all: 3, over: 1 });

      // 같은 번호 고객은 운영자가 붙인 이름만 싣는다. 없으면 null이고 화면이 고객 번호로 부른다.
      await run(browse.rename(full, "홍길동"));
      for (const shown of [(await run(browse.list(listing))).items[0]!.businesses, (await run(browse.get(over))).businesses]) {
        expect(shown[0]!.sameNumberCustomers).toEqual([{ workspaceId: full, operatorName: "홍길동" }, { workspaceId: undecided, operatorName: null }]);
      }
      const overOnly = await run(browse.list({ ...listing, state: "over" }));
      expect([overOnly.total, overOnly.items.map((item) => item.workspaceId)]).toEqual([1, [over]]);

      // 번호가 업체 둘로 갈리면 `eaT 업체가 둘`이지 투찰 기록을 못 찾은 것이 아니다. 갈린 번호만 등록한 고객은 그 칩에 들지 않는다.
      await owner.unsafe(`
        insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value
        values (9007199254740998, 9007199254740993, '${observedBusinessNumberHyphenated}');
        insert into core.supplier_party (supplier_party_id, type, business_number_code_value_id) overriding system value
        values (${rivalSupplierPartyId}, 'company', 9007199254740998);
      `);
      const unobserved = await run(browse.list({ ...listing, state: "unobserved" }));
      expect([unobserved.counts.unobserved, unobserved.items.map((item) => item.workspaceId)]).toEqual([2, [over, undecided]]);
      expect((await run(browse.get(full))).businesses.map((business) => business.status)).toEqual(["conflict"]);
    });
  }, 180_000);

  test("새 고객은 사업장 등록 이력·이용권 이력 없음·빼기 안 함이고 빼기는 사건 줄과 변경 기록을 함께 남긴다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-09T01:00:00Z"));
      const { browse, passes, revoke, changes } = setup(api as unknown as Sql, clock);
      const sql = api as unknown as Sql;
      const operatorId = await operator(sql);
      const fail = (effect: Promise<unknown>) => effect.then(() => null, (error: unknown) => String(error));

      // 가입만 한 계정(사업장 없음)과 이용권을 받은 계정은 새 고객이 아니다. 사업장을 넣었다 스스로 뺀 계정과
      // 받은 이용권을 운영자가 무른(취소한) 계정은 새 고객이다 — 무른 줄은 이용권 이력이 아니다.
      const signedUp = await customer(sql, { subject: "s-signed", email: "signed@example.com", createdAt: "2026-12-01T00:00:00Z" });
      const withdrawn = await customer(sql, { subject: "s-withdrawn", email: "withdrawn@example.com", createdAt: "2026-12-02T00:00:00Z" });
      const paid = await customer(sql, { subject: "s-paid", email: "paid@example.com", createdAt: "2026-12-03T00:00:00Z" });
      const undone = await customer(sql, { subject: "s-undone", email: "undone@example.com", createdAt: "2026-12-04T00:00:00Z" });
      await register(sql, withdrawn, unobservedBusinessNumber);
      await register(sql, undone, "9000000603");
      await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: undone, length: { kind: "months", months: 1 }, reason: "pilot", payerName: null, memo: null }));
      const [undonePass] = await sql.unsafe(`select account_pass_id::text as id from app.account_pass where workspace_id = ${undone}`);
      const undoneOutcome = await run(passes.cancel({ actorPrincipalId: operatorId, workspaceId: undone, accountPassId: BigInt(String(undonePass!.id)) }));
      expect(undoneOutcome.kind).toBe("saved");
      await register(sql, paid, observedBusinessNumber);
      await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: paid, length: { kind: "months", months: 1 }, reason: "payment", payerName: null, memo: null }));

      // 고객이 스스로 뺀 사업장도 등록 이력이다(등록 기준은 텔레그램 새 고객 알림과 같다). 고객 빼기와 같은 저장소 길로 빼서
      // 처리자 열이 그 고객 구성원으로 채워지는지까지 본다.
      const withdrawnBusiness = (await run(browse.get(withdrawn))).businesses[0]!.registeredBusinessId;
      const [member] = await sql.unsafe(`select principal_id::text as id from app.workspace_membership where workspace_id = ${withdrawn}`);
      await new DrizzleAccountRepository(drizzle({ client: sql as never }) as unknown as AccountDatabase).revokeBusiness({
        workspaceId: withdrawn,
        registeredBusinessId: BigInt(withdrawnBusiness),
        actorPrincipalId: BigInt(String(member!.id)),
      });

      const newIds = async () => (await run(browse.list({ ...listing, state: "new" }))).items.map((item) => item.workspaceId);
      expect([...(await newIds())].sort()).toEqual([withdrawn, undone].sort());
      expect((await run(browse.list(listing))).counts.new).toBe(2);
      expect((await run(changes.read(undone))).newCustomer).toEqual({ state: "new" });
      expect((await run(changes.read(withdrawn))).newCustomer).toEqual({ state: "new" });
      expect((await run(changes.read(signedUp))).newCustomer).toEqual({ state: "none" });
      expect((await run(changes.read(paid))).newCustomer).toEqual({ state: "none" });

      // 빼기: 칩·수에서 빠지고, `확인함`과 같은 시각의 사건 줄이 한 번만 남는다. 두 번 눌러도 한 번이다.
      clock.set("2026-12-09T02:00:00Z");
      const dismissed = await run(changes.dismiss({ workspaceId: withdrawn, actorPrincipalId: operatorId }));
      expect(dismissed.newCustomer.state).toBe("dismissed");
      await run(changes.dismiss({ workspaceId: withdrawn, actorPrincipalId: operatorId }));
      expect(await newIds()).toEqual([undone]);
      expect((await run(browse.list(listing))).items.find((item) => item.workspaceId === withdrawn)?.isNew).toBe(false);
      const events = await sql.unsafe(`select kind from app.operator_event where workspace_id = ${withdrawn} and kind = 'customer_dismissed'`);
      expect(events).toHaveLength(1);

      // 변경 기록: 최근 순으로 빼기 → 고객이 스스로 뺀 사업장 → 등록. 운영자가 뺀 사업장은 처리자가 운영자다.
      expect(dismissed.changes.map((change) => change.kind)).toEqual(["new-customer-dismissed", "business-revoked", "business-registered"]);
      expect(dismissed.changes[1]).toMatchObject({ kind: "business-revoked", revoker: "customer", businessNumber: unobservedBusinessNumber });
      await register(sql, withdrawn, observedBusinessNumber);
      const again = (await run(browse.get(withdrawn))).businesses[0]!.registeredBusinessId;
      await run(revoke.execute({ workspaceId: withdrawn, registeredBusinessId: again, actorPrincipalId: operatorId }));
      const revokedByOperator = (await run(changes.read(withdrawn))).changes.find((change) =>
        change.kind === "business-revoked" && change.registeredBusinessId === again);
      expect(revokedByOperator).toMatchObject({ revoker: "operator" });

      // 새 고객이 아닌 고객은 뺄 수 없고(409), 없는 고객은 404다.
      expect(await fail(run(changes.dismiss({ workspaceId: paid, actorPrincipalId: operatorId })))).toContain("not a new customer");
      expect(await fail(run(changes.dismiss({ workspaceId: signedUp, actorPrincipalId: operatorId })))).toContain("not a new customer");
      expect(await fail(run(changes.read(9_999n)))).toContain("Operator customer was not found");

      // 뺀 뒤 이용권을 받으면 `확인함`이 아니라 판정 밖이다.
      await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: withdrawn, length: { kind: "months", months: 1 }, reason: "pilot", payerName: null, memo: null }));
      expect((await run(changes.read(withdrawn))).newCustomer).toEqual({ state: "none" });
    });
  }, 180_000);

  test("학습 값 표시는 값 판정과 같이 업체로 이어진 등록 사업장 모두에 붙고 지정은 보지 않는다(#827)", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-09T01:00:00Z"));
      const { browse, passes } = setup(api as unknown as Sql, clock);
      const sql = api as unknown as Sql;
      const core = owner as unknown as Sql;
      const operatorId = await operator(sql);
      // 대조되는 두 번째 업체다. 사업자번호는 검증번호가 맞는 합성 번호다.
      const [second] = await core.unsafe(`
        insert into core.code_value (code_scheme_id, code) values (9007199254740993, '9000000020') returning code_value_id::text as id
      `);
      const [secondParty] = await core.unsafe(`
        insert into core.supplier_party (type, business_number_code_value_id) values ('company', ${String(second!.id)})
        returning supplier_party_id::text as id
      `);
      const secondPartyId = String(secondParty!.id);
      const household = await customer(sql, { subject: "s-two", email: "two@example.com", createdAt: "2026-10-01T00:00:00Z" });
      await register(sql, household, observedBusinessNumber);
      await register(sql, household, "9000000020");
      await register(sql, household, unobservedBusinessNumber);
      await run(passes.grant({ actorPrincipalId: operatorId, workspaceId: household, length: { kind: "months", months: 1 }, reason: "pilot", payerName: null, memo: null }));
      const statuses = async () => (await run(browse.get(household))).businesses.map((business) => [business.businessNumber, business.status]);

      expect(await statuses()).toEqual([[observedBusinessNumber, "learned"], ["9000000020", "learned"], [unobservedBusinessNumber, "unobserved"]]);

      // 값 받는 업체 지정과 옛 스위치 줄은 표시를 바꾸지 않는다.
      await sql.unsafe(`
        insert into app.learned_pick_designation (workspace_id, supplier_party_id, designated_at, designated_by_principal_id, cause)
        values (${household}, ${secondPartyId}, now(), ${operatorId}, 'operator');
        insert into app.learned_pick_enablement (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
        values (${household}, ${linkedSupplierPartyId}, now(), ${operatorId});
      `);
      expect(await statuses()).toEqual([[observedBusinessNumber, "learned"], ["9000000020", "learned"], [unobservedBusinessNumber, "unobserved"]]);

      // 사업장을 빼면 그 줄만 사라진다.
      await sql.unsafe(`update app.registered_business set revoked_at = now() where workspace_id = ${household} and business_number = '9000000020'`);
      expect(await statuses()).toEqual([[observedBusinessNumber, "learned"], [unobservedBusinessNumber, "unobserved"]]);
    });
  }, 180_000);

  test("계정 500개에서도 한 쪽을 1초 안에 거르고 센다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const clock = new MovableClock(Temporal.Instant.from("2026-12-09T01:00:00Z"));
      const { browse } = setup(api as unknown as Sql, clock);
      // 계정·멤버·사업장 둘·이용권 한 줄씩을 한 번에 만든다. 사업장 번호는 고객마다 다르고 열에 하나는 다른 고객과 같다.
      await owner.unsafe(`
        with made as (
          insert into app.principal (created_at) select now() from generate_series(1, 500) returning principal_id
        ), numbered as (
          select principal_id, row_number() over (order by principal_id) as n from made
        ), users as (
          insert into app.auth_user (id, name, email, "emailVerified", "createdAt", "updatedAt")
          select 'bulk-' || n, '사장님', 'bulk' || n || '@example.com', true, now(), now() from numbered
          returning id
        ), identities as (
          insert into app.identity_subject (principal_id, provider, issuer, subject)
          select principal_id, 'better-auth', 'urn:eatbid:auth', 'bulk-' || n from numbered
          returning principal_id
        )
        select count(*) from identities;
      `);
      await owner.unsafe(`
        insert into app.workspace (name, created_at)
        select '내 워크스페이스', now() - (n || ' days')::interval from generate_series(1, 500) as n;
        insert into app.workspace_membership (workspace_id, principal_id, role)
        select workspace.workspace_id, principal.principal_id, 'owner'
          from (select workspace_id, row_number() over (order by workspace_id) as n from app.workspace) workspace
          join (select principal_id, row_number() over (order by principal_id) as n from app.identity_subject) principal using (n);
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
        select membership.workspace_id, lpad((membership.workspace_id * 10 + side)::text, 10, '0'), membership.principal_id
          from app.workspace_membership membership cross join generate_series(1, 2) as side;
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
        select membership.workspace_id, '${observedBusinessNumber}', membership.principal_id
          from app.workspace_membership membership where membership.workspace_id % 10 = 0;
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, payer_name, created_at)
        select workspace_id, now() - interval '20 days', now() + ((workspace_id % 60) - 10 || ' days')::interval, 'payment',
               '입금자' || workspace_id, now() - interval '20 days'
          from app.workspace where workspace_id % 3 <> 0;
        analyze;
      `);

      const timings: number[] = [];
      for (const query of [listing, { ...listing, sort: "ends" }, { ...listing, sort: "name", q: "입금자4" }, { ...listing, state: "no-value" }] as const) {
        const started = performance.now();
        const page = await run(browse.list(query));
        timings.push(performance.now() - started);
        expect(page.items.length).toBeGreaterThan(0);
        expect(page.items.length).toBeLessThanOrEqual(50);
      }
      const all = await run(browse.list(listing));
      expect(all.total).toBe(500);
      expect(all.counts.new).toBe(166);
      console.info(`운영 고객 목록 500계정 쪽 하나(ms): ${timings.map((value) => value.toFixed(0)).join(", ")}`);
      expect(Math.max(...timings)).toBeLessThan(1_000);
    });
  }, 240_000);
});
