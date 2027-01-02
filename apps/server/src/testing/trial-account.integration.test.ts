// docker PostgreSQL이 필요한 통합 시험이다. 운영 절차 문서의 SQL로 체험 계정을 만들어 이용권, 자리, 번호를 모두 준 뒤(ADR 0159), 고객을 세는 조회와
// 고객이 받는 번호가 한 글자도 달라지지 않는지 실제 서버로 확인한다. 고객을 세는 조회의 목록은 `account-kind-server.fixture.ts`의 `customerSide`다.
import { describe, expect, test } from "bun:test";
import { maxRegisteredBusinesses, operatorAccountPassV1Operations, operatorAccountSeatV1Operations, operatorTrialAccountV1Operations } from "@eatbid/contracts";
import { drizzle } from "drizzle-orm/postgres-js";
import request from "supertest";

import {
  appContents, changedTables, cookieHeader, customerSide, NUMBERS, operationOf, pathOf, procedureSql, read, READS, readStatuses, sampleContext,
  TEST_SERVER_ORIGIN, UNSEEN_NUMBER, withServer, type Running,
} from "../../fixtures/account-kind-server.fixture";
import { createTestAuth } from "../../fixtures/auth-session.fixture";
import type { TestSql } from "../../fixtures/disposable-database.fixture";
import { rewrite } from "../../fixtures/ticket-database.fixture";
import { issueTrialSession } from "../platform/auth/trial-session";

const PROCEDURE = "docs/operations/trial-account.md";
const TRIAL = "(select workspace_id from app.workspace where kind = 'trial')";
/** 고객이 등록하지 않은, 투찰 이력이 있는 업체의 번호다. */
const OWN_NUMBER = NUMBERS[9]!;

const PASS_END = "2027-08-31T15:00:00Z";

const trialIdOf = async (owner: TestSql): Promise<bigint> =>
  BigInt((await owner.unsafe<{ id: string }[]>(`select workspace_id::text as id from app.workspace where kind = 'trial'`))[0]!.id);

/** 번호를 고객보다 먼저 등록하고, 고객과 같은 자리에 넣는다. 운영자 API로 자리를 바꾸는 시험은 `account-seats.integration.test.ts`에 있다. */
async function createTrialAccount({ owner }: Running, numbers: readonly string[]): Promise<bigint> {
  await owner.unsafe(procedureSql(PROCEDURE, "trial-account:create"));
  for (const number of numbers) {
    await owner.unsafe(`insert into app.registered_business (workspace_id, business_number, registered_by_principal_id, registered_at)
      values (${TRIAL}, '${number}', 1, '2026-01-01T00:00:00Z')`);
  }
  await owner.unsafe(`insert into app.account_seat (workspace_id, region_code_value_id, item_code_value_id, added_at, added_by_principal_id)
    values (${TRIAL}, 411, 1402, '2026-09-01T00:00:00Z', 1)`);
  // 절차는 만드는 날부터 1년을 준다. 시험 서버의 시각은 그보다 앞이라 이 시각에 살아 있는 기간으로 옮긴다.
  await rewrite(owner, `update app.account_pass set starts_at = '2026-09-01T00:00:00Z', ends_at = '${PASS_END}' where workspace_id = ${TRIAL}`);
  return await trialIdOf(owner);
}

async function trialCookie(api: TestSql): Promise<string> {
  const issued = await issueTrialSession({ auth: createTestAuth(api).auth, database: drizzle({ client: api }) });
  expect(issued).not.toBeNull();
  return cookieHeader(issued!);
}

const tickets = async (owner: TestSql) => [...await owner.unsafe(`
  select workspace_id::text, business_number, auction_attempt_id::text, assignment_sequence, amount::text, reason, method_version
    from app.value_split_assignment order by auction_attempt_id, assignment_sequence`)];

interface ValueRows {
  readonly rows: readonly { readonly businesses: readonly { readonly cell: { readonly state: string } }[] }[];
}

/** 넣을 공고 화면의 값 칸이다. */
async function noticeValues({ server }: Running, cookie: string, businessId: bigint): Promise<ValueRows> {
  const response = await read(server, cookie, pathOf(operationOf("getMyNoticeValues"), sampleContext(businessId)));
  expect(response.status).toBe(200);
  return response.body as ValueRows;
}
const cellsOf = (values: ValueRows) => values.rows.flatMap((row) => row.businesses.map(({ cell }) => cell));

describe("체험 계정과 고객", () => {
  test("이용권과 자리를 받고 고객의 번호를 먼저 등록해도 고객을 세는 조회는 달라지지 않는다", async () => {
    await withServer(async (running) => {
      const { owner } = running;
      const before = await customerSide(running);
      await createTrialAccount(running, [...NUMBERS, UNSEEN_NUMBER]);
      const changedFrom = (after: Record<string, unknown>) => Object.keys(before).filter((key) => !Bun.deepEquals(before[key], after[key]));

      // 값을 계산할 사업장 목록에는 든다. 체험 계정의 업체에 K2와 지난 성적이 없으면 화면이 고객과 달라진다.
      expect(changedFrom(await customerSide(running))).toEqual(["valueTargets"]);

      // 이용권이 곧 끝나거나 끝난 뒤에도 운영 할 일에 오르지 않는다.
      for (const endsAt of ["2026-12-08T15:00:00Z", "2026-12-03T15:00:00Z"]) {
        await rewrite(owner, `update app.account_pass set ends_at = '${endsAt}' where workspace_id = ${TRIAL}`);
        expect((await customerSide(running)).tasks).toEqual(before.tasks);
      }
      await rewrite(owner, `update app.account_pass set ends_at = '${PASS_END}' where workspace_id = ${TRIAL}`);

      // 같은 계정이 고객이었다면 달라졌을 조회다.
      await rewrite(owner, "update app.workspace set kind = 'customer' where kind = 'trial'");
      expect(changedFrom(await customerSide(running))).toEqual(Object.keys(before));
    });
  }, 180_000);

  test("체험 계정으로 모든 읽기를 부른 뒤에도 고객은 같은 번호를 받고, app에는 아무것도 저장되지 않는다", async () => {
    await withServer(async (running) => {
      const { owner, api, server, customer } = running;
      // 사업장 하나는 고객의 것이 아니게 해, 체험 계정만 등록한 번호를 만든다.
      await rewrite(owner, `delete from app.registered_business where business_number = '${OWN_NUMBER}'`);
      const expected = await noticeValues(running, customer, 21n);
      const expectedTickets = await tickets(owner);
      expect(expectedTickets.length).toBeGreaterThan(0);
      const forget = () => rewrite(owner, "delete from app.value_split_assignment; delete from app.bid_display_record");
      await forget();

      await createTrialAccount(running, [OWN_NUMBER]);
      const trial = await trialCookie(api);
      const [business] = await owner.unsafe<{ id: string }[]>(`select registered_business_id::text as id from app.registered_business where workspace_id = ${TRIAL}`);
      const before = await appContents(owner);
      const statuses = await readStatuses(server, trial, BigInt(business!.id));
      const early = cellsOf(await noticeValues(running, trial, BigInt(business!.id)));
      expect(changedTables(before, await appContents(owner))).toEqual([]);
      expect(early.map((cell) => cell.state)).toEqual(early.map(() => "value"));

      expect(await noticeValues(running, customer, 21n)).toEqual(expected);
      expect(await tickets(owner)).toEqual(expectedTickets);
      // 고객의 번호가 정해진 뒤에도 같은 값이고, 고객의 금액과 겹치지 않는다.
      const late = cellsOf(await noticeValues(running, trial, BigInt(business!.id)));
      expect(late).toEqual(early);
      expect(await tickets(owner)).toEqual(expectedTickets);

      // 고객과 응답이 다른 것은 운영자만 보는 읽기뿐이다.
      const customerStatuses = await readStatuses(server, customer, 21n);
      const different = READS.filter(({ operationId }) => statuses[operationId] !== customerStatuses[operationId]);
      expect(different.length).toBeGreaterThan(0);
      expect(different.map(({ operationId }) => [operationId, statuses[operationId]])).toEqual(different.map(({ operationId }) => [operationId, 403]));
    });
  }, 180_000);

  test("체험 계정의 이용권을 바꿔도 새 고객과 이용권 알림에 쓰는 운영 사건이 남지 않는다", async () => {
    await withServer(async (running) => {
      const { owner, server, customer } = running;
      const workspaceId = await createTrialAccount(running, [OWN_NUMBER]);
      const extended = await request(server).post(operatorAccountPassV1Operations.extendAccountPass.buildPath({ path: { workspaceId: String(workspaceId) } }))
        .set("cookie", customer).set("origin", TEST_SERVER_ORIGIN).send({ length: { kind: "months", months: 1 }, reason: "pilot" });
      expect([extended.status, extended.body]).toMatchObject([200, { kind: "saved" }]);
      expect([...await owner.unsafe(`select kind from app.operator_event where workspace_id = ${workspaceId}`)]).toEqual([]);
    });
  }, 180_000);
});

describe("운영자가 체험 계정에 사업자번호 넣기", () => {
  const { getOperatorTrialAccount, addOperatorTrialBusiness } = operatorTrialAccountV1Operations;
  const registered = async (owner: TestSql) => [...await owner.unsafe<{ workspace: string; number: string; by: string }[]>(`
    select workspace_id::text as workspace, business_number as number, registered_by_principal_id::text as by from app.registered_business
     where revoked_at is null order by workspace_id, business_number`)];

  test("체험 계정에만 들어가고, 고객 계정이나 없는 계정의 번호를 경로에 넣으면 아무것도 쓰지 않는다", async () => {
    await withServer(async (running) => {
      const { owner, server, customer } = running;
      const find = async () => (await read(server, customer, getOperatorTrialAccount.buildPath({ path: undefined }))).body;
      const add = async (workspaceId: string, businessNumber: string) => {
        const { status, body } = await request(server).post(addOperatorTrialBusiness.buildPath({ path: { workspaceId } }))
          .set("cookie", customer).set("origin", TEST_SERVER_ORIGIN).send({ businessNumber });
        return status === 200 ? (body as { kind: string }).kind : status;
      };
      expect(await find()).toEqual({ workspaceId: null });
      const before = await registered(owner);
      expect(await add("1", UNSEEN_NUMBER)).toBe(404);

      const trialId = String(await createTrialAccount(running, []));
      expect(await find()).toEqual({ workspaceId: trialId });
      const contents = await appContents(owner);
      expect([await add("1", UNSEEN_NUMBER), await add("999", UNSEEN_NUMBER)]).toEqual([404, 404]);
      expect(changedTables(contents, await appContents(owner))).toEqual([]);

      // 고객이 이미 등록한 번호도 넣을 수 있다. 고객의 등록은 그대로다.
      expect([await add(trialId, UNSEEN_NUMBER), await add(trialId, NUMBERS[0]!), await add(trialId, UNSEEN_NUMBER)]).toEqual(["added", "added", "already-added"]);
      expect(await registered(owner)).toEqual([
        ...before, ...[NUMBERS[0]!, UNSEEN_NUMBER].sort().map((number) => ({ workspace: trialId, number, by: "1" })),
      ]);
      // 운영자가 새 고객의 일로 읽는 사건은 남지 않는다.
      expect(changedTables(contents, await appContents(owner))).toEqual(["registered_business"]);

      await owner.unsafe(`insert into app.registered_business (workspace_id, business_number, registered_by_principal_id)
        select ${trialId}, lpad((8000000000 + n)::text, 10, '0'), 1 from generate_series(1, ${maxRegisteredBusinesses - 2}) n`);
      expect(await add(trialId, OWN_NUMBER)).toBe("full");
    });
  }, 180_000);
});

describe("체험 세션", () => {
  test("읽기만 할 수 있는 10분 세션이고, 다시 받으면 앞의 세션은 끝난다", async () => {
    await withServer(async (running) => {
      const { api, server, owner } = running;
      const workspaceId = await createTrialAccount(running, [OWN_NUMBER]);
      const first = await trialCookie(api);
      const me = async (cookie: string) => (await read(server, cookie, pathOf(operationOf("getCurrentSession"), sampleContext(21n)))).body as { state: string };
      expect(await me(first)).toMatchObject({ state: "active" });
      const [session] = await owner.unsafe<{ seconds: number }[]>(`
        select round(extract(epoch from "expiresAt" - "createdAt"))::int as seconds from app.auth_session
         where "readOnly" and "userId" = (select identity.subject from app.identity_subject identity
                 join app.workspace_membership membership on membership.principal_id = identity.principal_id where membership.workspace_id = ${workspaceId})`);
      expect(session!.seconds).toBe(600);
      const write = await request(server).post(operatorAccountSeatV1Operations.addOperatorAccountSeats.buildPath({ path: { workspaceId: String(workspaceId) } }))
        .set("cookie", first).set("origin", TEST_SERVER_ORIGIN).send({ areaCodeValueIds: ["412"], items: ["육류"] });
      expect(write.status).toBe(403);

      // 앞 세션의 쿠키는 서명된 사본이 끝날 때까지 1분 안에서 통한다(ADR 0032 §12). 세션 줄은 바로 지워진다.
      const ids = async () => (await owner.unsafe<{ id: string }[]>('select id from app.auth_session where "readOnly"')).map(({ id }) => id);
      const before = await ids();
      expect(await me(await trialCookie(api))).toMatchObject({ state: "active" });
      const after = await ids();
      expect([before.length, after.length]).toEqual([1, 1]);
      expect(after).not.toEqual(before);
    });
  }, 180_000);

  test("체험 계정이 정한 꼴이 아니면 세션을 내주지 않는다", async () => {
    await withServer(async (running) => {
      const { api, owner } = running;
      const issued = async () => await issueTrialSession({ auth: createTestAuth(api).auth, database: drizzle({ client: api }) }) !== null;
      expect(await issued()).toBe(false);
      await createTrialAccount(running, [OWN_NUMBER]);
      expect(await issued()).toBe(true);

      const principal = `(select principal_id from app.principal_default_workspace where workspace_id = ${TRIAL})`;
      const broken = [
        ["고객이 함께 들어 있다", `insert into app.workspace_membership (workspace_id, principal_id, role) values (${TRIAL}, 1, 'owner')`,
          `delete from app.workspace_membership where workspace_id = ${TRIAL} and principal_id = 1`],
        ["기본 계정이 고객 계정이다", `update app.principal_default_workspace set workspace_id = 1 where principal_id = ${principal}`,
          `update app.principal_default_workspace set workspace_id = ${TRIAL} where principal_id <> 1`],
        ["운영자 권한이 있다", `insert into app.operator_grant (principal_id, granted_by_principal_id, reason) values (${principal}, 1, '체험 계정 시험')`,
          `delete from app.operator_grant where principal_id = ${principal}`],
        ["Google 계정이 이어져 있다", `insert into app.auth_account (id, "accountId", "providerId", "userId", "createdAt", "updatedAt")
            select 'trial-google', 'trial-google', 'google', id, now(), now() from app.auth_user where id = 'trial-account'`,
          "delete from app.auth_account where id = 'trial-google'"],
      ] as const;
      for (const [reason, breakIt, restore] of broken) {
        await rewrite(owner, breakIt);
        expect([reason, await issued()]).toEqual([reason, false]);
        await rewrite(owner, restore);
        expect([reason, await issued()]).toEqual([reason, true]);
      }
    });
  }, 180_000);
});
