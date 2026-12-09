import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { systemClock, Temporal, type Clock } from "@eatbid/domain";

import { withAccountDatabase } from "../../fixtures/account.fixture";
import { AccountPassWorkspaceNotFound } from "../modules/entitlement/application/account-pass-store";
import { AdministerAccountPasses, type AccountPassCommandOutcome } from "../modules/entitlement/application/administer-account-passes";
import { DrizzleAccountPassStore } from "../modules/entitlement/infrastructure/drizzle/drizzle-account-pass-store";
import type { SeatAssignmentDatabase } from "../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { NumberLinkWaitReader } from "../modules/entitlement/infrastructure/number-link-wait-reader";
import { DrizzleNumberLinkStore } from "../modules/procurement/infrastructure/drizzle/drizzle-number-link-store";
import { createUnitOfWork } from "../platform/database/unit-of-work";

type Sql = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

const at = (text: string) => Temporal.Instant.from(text);

async function principal(api: Sql): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.principal default values returning principal_id::text as id`);
  return BigInt(String(row!.id));
}

async function workspace(api: Sql, name: string): Promise<bigint> {
  const [row] = await api.unsafe(`insert into app.workspace (name) values ('${name}') returning workspace_id::text as id`);
  return BigInt(String(row!.id));
}

class MovableClock implements Clock {
  constructor(private instant: Temporal.Instant) {}
  now(): Temporal.Instant {
    return this.instant;
  }
  set(value: string): void {
    this.instant = Temporal.Instant.from(value);
  }
}

function saved(outcome: AccountPassCommandOutcome) {
  if (outcome.kind !== "saved") throw new Error(`저장되지 않음: ${JSON.stringify(outcome.rejection)}`);
  return outcome.accountPass;
}

function counted(view: ReturnType<typeof saved>) {
  return view.passes
    .filter((pass) => pass.canceledAt === null)
    .map((pass) => [pass.startsAt.toString(), pass.endsAt.toString()]);
}

function setup(api: Sql, clock: Clock) {
  const database = drizzle({ client: api as never });
  const store = new DrizzleAccountPassStore(database as unknown as SeatAssignmentDatabase);
  const snapshot = createUnitOfWork({ transaction: (work) => database.transaction((transaction) => work(transaction)) });
  return new AdministerAccountPasses(store, new NumberLinkWaitReader(snapshot, new DrizzleNumberLinkStore()), clock);
}

const run = <A, E>(effect: Effect.Effect<A, E>) => Effect.runPromise(effect);

describe("운영자 계정 이용권", () => {
  test("발급·연장·일괄 연장·취소·해지가 상태 규칙대로 기간을 바꾸고 기록을 남긴다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const operator = await principal(api);
      const household = await workspace(api, "아버님 계정");
      const grandfather = await workspace(api, "할아버님 계정");
      const ended = await workspace(api, "끝난 계정");

      // KST 2026-12-09 13:00
      const clock = new MovableClock(at("2026-12-09T04:00:00Z"));
      const admin = setup(api, clock);
      const base = { actorPrincipalId: operator, memo: null };

      // 발급: 지금부터, 1달이면 만료일 2027-01-08(끝 2027-01-09 0시 KST).
      const granted = saved(await run(admin.grant({
        ...base, workspaceId: household, length: { kind: "months", months: 1 }, reason: "payment", payerName: "김오뚜기",
      })));
      expect(counted(granted)).toEqual([["2026-12-09T04:00:00Z", "2027-01-08T15:00:00Z"]]);
      expect(granted.passes[0]!.cancelableUntil).toEqual(at("2026-12-09T15:00:00Z"));
      expect(granted.events.map((event) => event.kind)).toEqual(["granted"]);

      // 이용 중인 계정에 다시 발급하면 거절하고 끝을 알려 준다 — 연장을 쓴다.
      expect(await run(admin.grant({
        ...base, workspaceId: household, length: { kind: "months", months: 1 }, reason: "payment", payerName: null,
      }))).toEqual({ kind: "rejected", rejection: { reason: "pass-active", endsAt: at("2027-01-08T15:00:00Z") } });

      // 연장은 옛 만료일 다음 날(지금 끝)부터 잇는다. 발급 줄은 이제 가장 나중 줄이 아니라 취소 기한이 사라진다.
      const extended = saved(await run(admin.extend({
        ...base, workspaceId: household, length: { kind: "months", months: 3 }, reason: "payment", payerName: "김오뚜기",
      })));
      expect(counted(extended)).toEqual([
        ["2026-12-09T04:00:00Z", "2027-01-08T15:00:00Z"],
        ["2027-01-08T15:00:00Z", "2027-04-08T15:00:00Z"],
      ]);
      expect(extended.passes.map((pass) => pass.cancelableUntil)).toEqual([null, at("2027-01-08T15:00:00Z")]);

      // 다른 운영자가 본 옛 줄로 취소하면 가장 나중 줄이 아니라 거절된다.
      const firstId = extended.passes[0]!.accountPassId;
      const extensionId = extended.passes[1]!.accountPassId;
      expect(await run(admin.cancel({ actorPrincipalId: operator, workspaceId: household, accountPassId: firstId })))
        .toEqual({ kind: "rejected", rejection: { reason: "not-latest" } });

      // 연장 줄은 시작 전까지 무를 수 있다. 무른 자리에 다시 연장할 수 있다(취소한 줄은 겹침 제약에서 빠진다).
      clock.set("2026-12-20T04:00:00Z");
      const canceled = saved(await run(admin.cancel({ actorPrincipalId: operator, workspaceId: household, accountPassId: extensionId })));
      expect(counted(canceled)).toEqual([["2026-12-09T04:00:00Z", "2027-01-08T15:00:00Z"]]);
      // 무른 뒤에는 발급 줄이 다시 가장 나중 줄이지만, 오늘 발급한 줄이 아니므로 취소 기한이 이미 지났다.
      expect(canceled.passes.map((pass) => pass.cancelableUntil)).toEqual([null, null]);

      // 끝난 계정 하나를 만든다: 12-01에 발급한 1달 뒤 시계를 넘긴다.
      clock.set("2026-11-01T04:00:00Z");
      saved(await run(admin.grant({ ...base, workspaceId: ended, length: { kind: "months", months: 1 }, reason: "pilot", payerName: null })));
      clock.set("2026-12-20T04:00:00Z");
      saved(await run(admin.grant({ ...base, workspaceId: grandfather, length: { kind: "until", expiresOn: Temporal.PlainDate.from("2027-01-31") }, reason: "free", payerName: "박청솔" })));

      // 일괄 연장: 한 transaction, 계정마다 결과. 끝난 계정은 다시 주지 않고, 없는 계정은 따로 말한다.
      const requestId = "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b11";
      const bulk = { actorPrincipalId: operator, requestId, months: 3, reason: "payment" as const, memo: null };
      const first = await run(admin.bulkExtend({ ...bulk, workspaceIds: [grandfather, household, ended, 999_999n] }));
      expect(first).toEqual([
        { kind: "extended", workspaceId: grandfather, previousEndsAt: at("2027-01-31T15:00:00Z"), endsAt: at("2027-04-30T15:00:00Z") },
        { kind: "extended", workspaceId: household, previousEndsAt: at("2027-01-08T15:00:00Z"), endsAt: at("2027-04-08T15:00:00Z") },
        { kind: "rejected", workspaceId: ended, rejection: { reason: "pass-ended" } },
        { kind: "not-found", workspaceId: 999_999n },
      ]);
      // 같은 요청 id 재전송은 이미 늘린 계정을 건너뛴다. 입금자는 계정마다 지난번 줄의 것을 잇는다.
      const again = await run(admin.bulkExtend({ ...bulk, workspaceIds: [household, grandfather] }));
      expect(again.map((item) => item.kind)).toEqual(["already-extended", "already-extended"]);
      const afterBulk = await run(admin.read(grandfather));
      expect(afterBulk.passes.map((pass) => pass.payerName)).toEqual(["박청솔", "박청솔"]);

      // 해지: 확인 번호가 다르면 막고, "기타"는 메모가 있어야 하며, 지난 날로 되감지 않는다.
      const terminate = { actorPrincipalId: operator, workspaceId: household, memo: null };
      expect(await run(admin.terminate({ ...terminate, confirmWorkspaceId: grandfather, point: { kind: "now" }, reason: "refund" })))
        .toEqual({ kind: "rejected", rejection: { reason: "confirmation-mismatch" } });
      expect(await run(admin.terminate({ ...terminate, confirmWorkspaceId: household, point: { kind: "now" }, reason: "other" })))
        .toEqual({ kind: "rejected", rejection: { reason: "memo-required" } });
      expect(await run(admin.terminate({
        ...terminate, confirmWorkspaceId: household, point: { kind: "on", expiresOn: Temporal.PlainDate.from("2026-12-19") }, reason: "refund",
      }))).toEqual({ kind: "rejected", rejection: { reason: "termination-in-past" } });
      expect(await run(admin.terminate({
        ...terminate, confirmWorkspaceId: household, point: { kind: "on", expiresOn: Temporal.PlainDate.from("2027-05-01") }, reason: "refund",
      }))).toEqual({ kind: "rejected", rejection: { reason: "termination-after-pass-end", endsAt: at("2027-04-08T15:00:00Z") } });

      // 만료일 12-31로 해지하면 지금 줄은 2027-01-01 0시에 닫히고, 뒤에 이어 둔 연장 줄은 시작 시각으로 잘려 빈 기간이 된다.
      const terminated = saved(await run(admin.terminate({
        ...terminate, confirmWorkspaceId: household, point: { kind: "on", expiresOn: Temporal.PlainDate.from("2026-12-31") }, reason: "correction",
      })));
      expect(counted(terminated)).toEqual([
        ["2026-12-09T04:00:00Z", "2026-12-31T15:00:00Z"],
        ["2027-01-08T15:00:00Z", "2027-01-08T15:00:00Z"],
      ]);
      expect(terminated.events.filter((event) => event.kind === "terminated").map((event) => event.reason)).toEqual(["correction", "correction"]);
      // 해지 뒤에는 남은 줄을 무르지 못한다 — 해지에는 되돌리기가 없다.
      expect(terminated.passes.every((pass) => pass.cancelableUntil === null)).toBe(true);

      // 해지일이 지나면 끝난 계정이라 연장은 오늘부터 다시 주는 발급이 된다.
      clock.set("2027-01-05T04:00:00Z");
      const reopened = saved(await run(admin.extend({
        ...base, workspaceId: household, length: { kind: "months", months: 1 }, reason: "payment", payerName: null,
      })));
      expect(reopened.events[0]).toMatchObject({ kind: "granted", nextEndsAt: at("2027-02-04T15:00:00Z") });

      // bun의 expect().rejects는 멈출 수 있어 결과를 직접 받는다.
      const missing = await run(admin.read(999_999n)).then(() => null, (error: unknown) => error);
      expect(missing).toBeInstanceOf(AccountPassWorkspaceNotFound);

      // 겹침 금지는 DB가 마지막으로 지킨다: 잠금을 거치지 않은 쓰기도 취소되지 않은 기간과 겹치면 막힌다.
      const overlap = await owner.unsafe(`
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
        values (${household}, '2027-01-10T00:00:00Z', '2027-01-20T00:00:00Z', 'payment', ${operator}, now())
      `).then(() => "inserted", (error: { code?: string }) => error.code);
      expect(overlap).toBe("23P01");
      // 사유 묶음은 기록 종류를 따른다: 발급 기록에 해지 사유를 넣을 수 없다.
      const mixed = await owner.unsafe(`
        insert into app.account_pass_event (account_pass_id, workspace_id, kind, occurred_at, actor_principal_id, reason)
        values (${firstId}, ${household}, 'granted', now(), ${operator}, 'refund')
      `).then(() => "inserted", (error: { code?: string }) => error.code);
      expect(mixed).toBe("23514");
    });
  }, 120_000);

  test("판정 교체 전 옮기기는 지금 값을 받는 계정(살아 있는 활성 자리 + 켜진 스위치)에만 이용권 줄을 만든다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const operator = await principal(api);
      const receiving = await workspace(api, "지금 값을 받는 계정");
      const seatOnly = await workspace(api, "자리만 있는 계정");
      const switchOnly = await workspace(api, "스위치만 있는 계정");
      await owner.unsafe(`
        insert into core.code_scheme (code_scheme_id, namespace, owner, version_policy, valid_time_policy)
        overriding system value values (9400000000000001, 'eat:eligibility-area', 'aT', 'source-managed', 'effective-dated');
        insert into core.code_value (code_value_id, code_scheme_id, code) overriding system value values
          (9400000000000011, 9400000000000001, '15653'), (9400000000000012, 9400000000000001, '15659');
      `);
      const seat = (workspaceId: bigint, region: string, starts: string, ends: string) => `
        insert into app.market_seat (workspace_id, region_code_value_id, item_code_value_id, state, starts_at, ends_at, priority_started_at)
        values (${workspaceId}, ${region}, ${region}, 'active', now() + interval '${starts}', now() + interval '${ends}', now() + interval '${starts}')`;
      await owner.unsafe(seat(receiving, "9400000000000011", "-3 days", "88 days"));
      await owner.unsafe(seat(receiving, "9400000000000012", "-2 days", "90 days"));
      await owner.unsafe(seat(seatOnly, "9400000000000011", "100 days", "200 days"));
      await owner.unsafe(seat(switchOnly, "9400000000000012", "-60 days", "-30 days"));
      for (const workspaceId of [receiving, switchOnly]) {
        await owner.unsafe(`
          insert into app.learned_pick_enablement (workspace_id, supplier_party_id, enabled_at, enabled_by_principal_id)
          values (${workspaceId}, 1946, now(), ${operator})
        `);
      }

      // 마이그레이션 파일의 옮기기 문장을 그대로 다시 돌린다. 빈 DB에 마이그레이션을 적용할 때는 옮길 줄이 없었으므로 표가 비어 있다.
      const directory = join(import.meta.dir, "../../../../packages/db/drizzle");
      const folder = readdirSync(directory).find((name) => name.endsWith("_account_pass_exclusion"));
      const statements = readFileSync(join(directory, folder!, "migration.sql"), "utf8")
        .split("--> statement-breakpoint")
        .filter((statement) => /INSERT INTO "app"\."account_pass/.test(statement));
      expect(statements).toHaveLength(2);
      expect((await owner.unsafe(`select count(*)::int as count from app.account_pass`))[0]!.count).toBe(0);
      for (const statement of statements) await owner.unsafe(statement);

      const moved = await owner.unsafe(`
        select pass.workspace_id::text as workspace_id, pass.reason, pass.created_by_principal_id,
               pass.starts_at = (select min(starts_at) from app.market_seat where workspace_id = pass.workspace_id) as from_first_seat,
               pass.ends_at = (select max(ends_at) from app.market_seat where workspace_id = pass.workspace_id) as to_last_seat,
               (select array_agg(kind) from app.account_pass_event event where event.account_pass_id = pass.account_pass_id) as kinds
          from app.account_pass pass
      `);
      expect([...moved]).toEqual<object[]>([{
        workspace_id: String(receiving),
        reason: "pilot",
        created_by_principal_id: null,
        from_first_seat: true,
        to_last_seat: true,
        kinds: ["migrated"],
      }]);

      // 옮겨 온 줄은 운영자가 연 것이 아니라 취소 대상이 아니다.
      const view = await run(setup(api, systemClock).read(receiving));
      expect(view.passes.map((pass) => pass.cancelableUntil)).toEqual([null]);
    });
  }, 120_000);

  test("같은 사업자번호를 늦게 등록한 계정은 연결 계정이 정해지기 전에는 발급·연장·일괄 연장이 막히고, 먼저 등록한 계정은 막히지 않는다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const operator = await principal(api);
      const first = await workspace(api, "먼저 등록한 집");
      const late = await workspace(api, "늦게 등록한 집");
      await api.unsafe(`
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at)
        values (${first}, '9000000016', ${operator}, '2026-12-01T00:00:00Z'),
               (${late}, '9000000016', ${operator}, '2026-12-02T00:00:00Z')
      `);
      const use = setup(api, new MovableClock(at("2026-12-09T03:00:00Z")));
      const grant = (workspaceId: bigint) => run(use.grant({
        actorPrincipalId: operator, workspaceId, length: { kind: "months", months: 1 }, reason: "payment", payerName: null, memo: null,
      }));

      expect(await grant(late)).toEqual({ kind: "rejected", rejection: { reason: "number-link-pending" } });
      expect(await run(use.extend({
        actorPrincipalId: operator, workspaceId: late, length: { kind: "months", months: 1 }, reason: "payment", payerName: null, memo: null,
      }))).toEqual({ kind: "rejected", rejection: { reason: "number-link-pending" } });
      expect((await grant(first)).kind).toBe("saved");
      const bulk = await run(use.bulkExtend({
        actorPrincipalId: operator, requestId: "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b11", workspaceIds: [first, late], months: 1,
        reason: "payment", memo: null,
      }));
      expect(bulk.map((item) => [item.workspaceId, item.kind])).toEqual([[first, "extended"], [late, "rejected"]]);
      expect(await api.unsafe(`select count(*)::int as count from app.account_pass where workspace_id = ${late}`))
        .toEqual<object[]>([{ count: 0 }]);

      // 운영자가 연결 계정을 정하면(어느 쪽이든) 기다림이 풀린다.
      await api.unsafe(`
        insert into app.business_number_link (business_number, workspace_id, decided_at, decided_by_principal_id, cause)
        values ('9000000016', ${first}, '2026-12-09T02:00:00Z', ${operator}, 'link')
      `);
      expect((await grant(late)).kind).toBe("saved");
    });
  }, 120_000);

  test("이용권을 쓰면 같은 거래에서 운영 사건이 그 계정의 최종 끝을 담고, 바꾸지 않은 계정은 사건이 없다", async () => {
    await withAccountDatabase(async ({ owner, api }) => {
      const operator = await principal(api);
      const household = await workspace(api, "아버님 계정");
      const ended = await workspace(api, "끝난 계정");
      const clock = new MovableClock(at("2026-11-01T04:00:00Z"));
      const admin = setup(api, clock);
      const base = { actorPrincipalId: operator, memo: null };
      const events = async () => [...await owner.unsafe(`
        select workspace_id::text as workspace_id, kind, eat_firm_name,
               case when account_pass_ends_at is null then null
                    else to_char(account_pass_ends_at at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end as ends
          from app.operator_event order by operator_event_id
      `)];

      saved(await run(admin.grant({ ...base, workspaceId: ended, length: { kind: "months", months: 1 }, reason: "pilot", payerName: null })));
      clock.set("2026-12-09T04:00:00Z");
      saved(await run(admin.grant({ ...base, workspaceId: household, length: { kind: "months", months: 1 }, reason: "payment", payerName: null })));
      const extended = saved(await run(admin.extend({
        ...base, workspaceId: household, length: { kind: "months", months: 3 }, reason: "payment", payerName: null,
      })));
      saved(await run(admin.cancel({ actorPrincipalId: operator, workspaceId: household, accountPassId: extended.passes[1]!.accountPassId })));
      // 끝난 계정은 일괄 연장에서 거절되어 바뀐 것이 없으므로 사건도 없다.
      await run(admin.bulkExtend({
        actorPrincipalId: operator, requestId: "4d0e6a1c-6a7d-4f61-9b2a-1f2e3d4c5b6a", months: 1, reason: "payment", memo: null,
        workspaceIds: [household, ended],
      }));

      // 사업장이 없는 계정이라 상호는 비어 있다. 취소한 연장은 끝에서 빠진다.
      expect(await events()).toEqual<object[]>([
        { workspace_id: String(ended), kind: "account_pass_changed", eat_firm_name: null, ends: "2026-11-30T15:00:00Z" },
        { workspace_id: String(household), kind: "account_pass_changed", eat_firm_name: null, ends: "2027-01-08T15:00:00Z" },
        { workspace_id: String(household), kind: "account_pass_changed", eat_firm_name: null, ends: "2027-04-08T15:00:00Z" },
        { workspace_id: String(household), kind: "account_pass_changed", eat_firm_name: null, ends: "2027-01-08T15:00:00Z" },
        { workspace_id: String(household), kind: "account_pass_changed", eat_firm_name: null, ends: "2027-02-08T15:00:00Z" },
      ]);

      // 옮긴 이용권을 사건으로 채우는 마이그레이션 문장을 그대로 다시 돌린다: 살아 있는 이용권을 가진 계정마다 한 줄, 끝은 가장 늦은 끝이다.
      await owner.unsafe(`delete from app.operator_event`);
      const directory = join(import.meta.dir, "../../../../packages/db/drizzle");
      const folder = readdirSync(directory).find((name) => name.endsWith("_operator_event"));
      const backfill = readFileSync(join(directory, folder!, "migration.sql"), "utf8")
        .split("--> statement-breakpoint")
        .filter((statement) => /INSERT INTO "app"\."operator_event"/.test(statement));
      expect(backfill).toHaveLength(1);
      await owner.unsafe(backfill[0]!);
      expect((await events()).map((row) => [row.workspace_id, row.ends]).sort()).toEqual([
        [String(ended), "2026-11-30T15:00:00Z"],
        [String(household), "2027-02-08T15:00:00Z"],
      ].sort());
    });
  }, 120_000);
});
