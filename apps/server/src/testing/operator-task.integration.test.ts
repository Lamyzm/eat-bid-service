// docker PostgreSQL이 필요한 통합 테스트다. 운영 할 일의 계정·이용권 쪽 판정 SQL을 API 역할로 읽어, 새 고객·만료 7일 전·만료됨의
// 창과 `환불` 해지 제외, 다시 연락의 지금 값, 마지막 연락에서 메모·숨긴 기록 제외, 업체의 우리 고객을 고정한다(#701, admin-ia spec §3).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import { Temporal } from "@eatbid/domain";

import { linkedSupplierPartyId, observedBusinessNumber, unobservedBusinessNumber, withAccountDatabase } from "../../fixtures/account.fixture";
import type { AccountDatabase } from "../modules/account/infrastructure/drizzle/account-sql";
import { DrizzleOperatorTaskReader } from "../modules/account/infrastructure/drizzle/drizzle-operator-task-reader";
import type { SeatAssignmentDatabase } from "../modules/entitlement/infrastructure/drizzle/drizzle-seat-assignment-store";
import { DrizzlePassTaskReader } from "../modules/entitlement/infrastructure/drizzle/drizzle-pass-task-reader";

type Sql = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

// 2026-12-11 08:02 KST
const now = Temporal.Instant.from("2026-12-10T23:02:00Z");
const window = { now, today: Temporal.PlainDate.from("2026-12-11") };
const page = { offset: 0, limit: 50 };

async function one(api: Sql, query: string): Promise<bigint> {
  const [row] = await api.unsafe(query);
  return BigInt(String(row!.id));
}

describe("운영 할 일 PostgreSQL 판정", () => {
  test("새 고객·만료 두 종류·다시 연락이 창과 환불 해지를 지키고, 줄 설명은 메모를 빼고 우리 고객을 센다", async () => {
    await withAccountDatabase(async ({ api }) => {
      const database = drizzle({ client: api as never });
      const tasks = new DrizzleOperatorTaskReader(database as unknown as AccountDatabase);
      const passes = new DrizzlePassTaskReader(database as unknown as SeatAssignmentDatabase);
      const actor = await one(api, `insert into app.principal default values returning principal_id::text as id`);
      const customer = (name: string | null) => one(api, `
        insert into app.workspace (name, operator_name, created_at) values ('할 일 시험', ${name === null ? "null" : `'${name}'`}, '2026-12-01T00:00:00Z')
        returning workspace_id::text as id`);
      const register = (workspaceId: bigint, businessNumber: string, at: string, revoked = false) => api.unsafe(`
        insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at, revoked_at)
        values (${workspaceId}, '${businessNumber}', ${actor}, '${at}', ${revoked ? `'${at}'::timestamptz + interval '1 hour'` : "null"})`);
      const pass = (workspaceId: bigint, startsAt: string, endsAt: string) => one(api, `
        insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
        values (${workspaceId}, '${startsAt}', '${endsAt}', 'payment', ${actor}, '${startsAt}') returning account_pass_id::text as id`);
      const refund = (passId: bigint, workspaceId: bigint, nextEndsAt: string, reason = "refund") => api.unsafe(`
        insert into app.account_pass_event (account_pass_id, workspace_id, kind, occurred_at, actor_principal_id, reason, next_ends_at)
        values (${passId}, ${workspaceId}, 'terminated', '2026-12-01T00:00:00Z', ${actor}, '${reason}', '${nextEndsAt}')`);
      let request = 0;
      const note = (target: string, channel: string, at: string, retracted = false) => api.unsafe(`
        insert into app.operator_note (${target.startsWith("w") ? "workspace_id" : "supplier_party_id"}, channel, body, written_by_principal_id, written_at, request_id,
          retracted_at, retracted_by_principal_id)
        values (${target.slice(1)}, '${channel}', '기록', ${actor}, '${at}', '00000000-0000-4000-8000-${String(++request).padStart(12, "0")}',
          ${retracted ? `'${at}', ${actor}` : "null, null"})`);
      const followUp = (target: string, on: string | null, at: string) => api.unsafe(`
        insert into app.operator_follow_up_change (${target.startsWith("w") ? "workspace_id" : "supplier_party_id"}, next_contact_on, changed_by_principal_id, changed_at)
        values (${target.slice(1)}, ${on === null ? "null" : `'${on}'`}, ${actor}, '${at}')`);

      // 새 고객 둘은 같은 사업자번호(업체 9007…995)를 가졌고, 뺀 사업장만 남은 계정도 새 고객이다. 빼기를 누른 계정은 없다.
      const newcomer = await customer(null);
      await register(newcomer, observedBusinessNumber, "2026-12-09T00:00:00Z");
      const earlier = await customer(null);
      await register(earlier, observedBusinessNumber, "2026-12-08T00:00:00Z");
      const revokedOnly = await customer(null);
      await register(revokedOnly, unobservedBusinessNumber, "2026-12-10T00:00:00Z", true);
      const dismissed = await customer(null);
      await register(dismissed, unobservedBusinessNumber, "2026-12-07T00:00:00Z");
      await api.unsafe(`update app.workspace set new_customer_dismissed_at = '2026-12-09T00:00:00Z', new_customer_dismissed_by_principal_id = ${actor} where workspace_id = ${dismissed}`);

      // 만료일은 끝의 KST 날 − 1이다. 12-16 00:00 KST 끝은 만료일 12-15이고 오늘(12-11)부터 7일 안이다.
      const expiring = await customer("부산 사하식품");
      await pass(expiring, "2026-11-15T15:00:00Z", "2026-12-15T15:00:00Z");
      const far = await customer(null);
      await pass(far, "2026-12-01T15:00:00Z", "2027-03-01T15:00:00Z");
      const refundedActive = await customer(null);
      const cut = await pass(refundedActive, "2026-11-15T15:00:00Z", "2026-12-14T15:00:00Z");
      await refund(cut, refundedActive, "2026-12-14T15:00:00Z");
      // 만료됨은 만료일이 14일 안이고 어제까지다. 12-06 00:00 KST 끝은 만료일 12-05다.
      const expired = await customer(null);
      await pass(expired, "2026-11-05T15:00:00Z", "2026-12-05T15:00:00Z");
      const longAgo = await customer(null);
      await pass(longAgo, "2026-10-01T15:00:00Z", "2026-11-01T15:00:00Z");
      const refundedEnded = await customer(null);
      const ended = await pass(refundedEnded, "2026-11-06T15:00:00Z", "2026-12-06T15:00:00Z");
      await refund(ended, refundedEnded, "2026-12-06T15:00:00Z");
      // 환불 뒤 다시 연장해 끝이 바뀌면 옛 환불은 더 맞지 않는다.
      const extendedAfterRefund = await customer(null);
      const old = await pass(extendedAfterRefund, "2026-11-06T15:00:00Z", "2026-12-06T15:00:00Z");
      await refund(old, extendedAfterRefund, "2026-12-06T15:00:00Z");
      await pass(extendedAfterRefund, "2026-12-06T15:00:00Z", "2026-12-17T15:00:00Z");
      // 창의 끝값: 만료일 오늘+7(12-18)은 들고 오늘+8은 빠진다. `정정` 해지는 기간을 바로잡은 것이라 그대로 센다.
      const lastDay = await customer(null);
      await pass(lastDay, "2026-11-18T15:00:00Z", "2026-12-18T15:00:00Z");
      const dayAfter = await customer(null);
      await pass(dayAfter, "2026-11-19T15:00:00Z", "2026-12-19T15:00:00Z");
      const corrected = await customer(null);
      const fixed = await pass(corrected, "2026-11-13T15:00:00Z", "2026-12-13T15:00:00Z");
      await refund(fixed, corrected, "2026-12-13T15:00:00Z", "correction");
      // 만료됨의 끝값: 만료일 오늘−14(11-27)와 어제(12-10)는 들고 오늘−15는 빠진다.
      const fourteen = await customer(null);
      await pass(fourteen, "2026-10-27T15:00:00Z", "2026-11-27T15:00:00Z");
      const fifteen = await customer(null);
      await pass(fifteen, "2026-10-26T15:00:00Z", "2026-11-26T15:00:00Z");
      const yesterday = await customer(null);
      await pass(yesterday, "2026-11-10T15:00:00Z", "2026-12-10T15:00:00Z");

      const newOnes = await tasks.newCustomers(page);
      expect(newOnes.count).toBe(3);
      expect(newOnes.rows.map((row) => [row.workspaceId, row.registeredAt.toString(), row.sameNumberCustomerCount])).toEqual([
        [earlier, "2026-12-08T00:00:00Z", 1],
        [newcomer, "2026-12-09T00:00:00Z", 1],
        [revokedOnly, "2026-12-10T00:00:00Z", 0],
      ]);
      expect((await tasks.newCustomers({ offset: 2, limit: 1 })).rows.map((row) => row.workspaceId)).toEqual([revokedOnly]);
      expect([...(await tasks.newCustomerIds())].sort()).toEqual([newcomer, earlier, revokedOnly].sort());

      const soon = await passes.expiring(window, page);
      expect(soon.rows.map((row) => [row.workspaceId, row.endsAt.toString()])).toEqual([
        [corrected, "2026-12-13T15:00:00Z"],
        [expiring, "2026-12-15T15:00:00Z"],
        [extendedAfterRefund, "2026-12-17T15:00:00Z"],
        [lastDay, "2026-12-18T15:00:00Z"],
      ]);
      expect(soon.count).toBe(4);
      expect((await passes.expiring(window, { offset: 1, limit: 2 })).rows.map((row) => row.workspaceId)).toEqual([expiring, extendedAfterRefund]);
      const gone = await passes.expired(window, page);
      expect(gone.rows.map((row) => row.workspaceId)).toEqual([fourteen, expired, yesterday]);
      expect(gone.count).toBe(3);
      const standing = await passes.standing(window);
      expect([...standing.active].sort()).toEqual([expiring, far, refundedActive, extendedAfterRefund, lastDay, dayAfter, corrected].sort());
      expect([...standing.recentlyEnded].sort()).toEqual([fourteen, expired, yesterday].sort());

      // 다시 연락은 대상마다 가장 큰 변경 줄이 지금 값이다. 비운 날·미래 날은 뜨지 않는다. 고객과 업체가 날이 오래된 순으로 섞인다.
      await followUp(`w${expiring}`, "2026-12-09", "2026-12-01T00:00:00Z");
      await followUp(`w${expiring}`, "2026-12-20", "2026-12-02T00:00:00Z");
      await followUp(`w${expired}`, "2026-12-11", "2026-12-03T00:00:00Z");
      await followUp(`w${far}`, "2026-12-05", "2026-12-01T00:00:00Z");
      await followUp(`w${far}`, null, "2026-12-04T00:00:00Z");
      await followUp(`f${linkedSupplierPartyId}`, "2026-12-08", "2026-12-01T00:00:00Z");
      const due = await tasks.followUps(window.today, page);
      expect(due.count).toBe(2);
      expect(due.rows.map((row) => [row.target, row.nextContactOn.toString()])).toEqual([
        [{ kind: "firm", supplierPartyId: linkedSupplierPartyId }, "2026-12-08"],
        [{ kind: "customer", workspaceId: expired }, "2026-12-11"],
      ]);

      // 마지막 연락은 숨기지 않은 전화·문자·카톡 가운데 가장 최근 줄이다. 메모만 있거나 연락을 숨겼으면 없다.
      await note(`w${expiring}`, "phone", "2026-12-08T01:00:00Z");
      await note(`w${expiring}`, "memo", "2026-12-09T01:00:00Z");
      await note(`w${expired}`, "memo", "2026-12-09T01:00:00Z");
      await note(`w${expired}`, "message", "2026-12-10T01:00:00Z", true);
      await note(`f${linkedSupplierPartyId}`, "message", "2026-12-07T01:00:00Z");
      const described = await tasks.describeCustomers([expiring, expired]);
      expect(described.get(expiring)).toEqual({
        name: { kind: "operator", text: "부산 사하식품" },
        lastContact: { writtenAt: Temporal.Instant.from("2026-12-08T01:00:00Z"), channel: "phone" },
      });
      expect(described.get(expired)).toEqual({ name: { kind: "unnamed" }, lastContact: null });

      // 업체의 우리 고객은 넘긴 세는 고객 가운데 그 업체로 대조되는 사업장을 빼지 않고 가진 계정이다. 새 고객이 먼저다.
      const firms = await tasks.describeFirms([linkedSupplierPartyId], [expiring, newcomer, earlier], 1);
      expect(firms.get(linkedSupplierPartyId)).toEqual({
        label: null,
        ourCustomers: [{ workspaceId: earlier < newcomer ? earlier : newcomer, name: { kind: "unnamed" } }],
        ourCustomerCount: 2,
        lastContact: { writtenAt: Temporal.Instant.from("2026-12-07T01:00:00Z"), channel: "message" },
      });
      expect((await tasks.describeFirms([linkedSupplierPartyId], [], 20)).get(linkedSupplierPartyId)?.ourCustomerCount).toBe(0);
    });
  }, 120_000);
});
