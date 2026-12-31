// docker PostgreSQL이 필요한 통합 테스트다. 순수 규칙이 볼 수 없는 것 — 실제 등록·해지 문장이 남기는 시각, 결정 줄 고르기, 이용권 기간, 조회 횟수 — 만 본다.
import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { disposableDatabase, type TestSql } from "../../../../../../fixtures/disposable-database.fixture";
import { DrizzleAccountRepository, type AccountDatabase } from "../../../../account/infrastructure/drizzle/drizzle-account-repository";
import { createUnitOfWork, type TransactionDriver } from "../../../../../platform/database/unit-of-work";
import { groupWorkspaceOf } from "../domain/number-group";
import { DrizzleNumberGroupReader } from "../infrastructure/drizzle/drizzle-number-group-reader";

/** 지어낸 번호다. ADR 0148 예의 세 업체와, 아무도 등록하지 않은 번호다. */
const GANA = "9100000001";
const NARAE = "9100000002";
const DAON = "9100000003";
const NOBODY = "9100000009";
const [A, B, C, D] = [1n, 2n, 3n, 4n];
const NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");

const seed = `
  insert into app.principal (principal_id) overriding system value values (1);
  insert into app.workspace (workspace_id, name) overriding system value
  values (1, '계정 가'), (2, '계정 나'), (3, '계정 다'), (4, '계정 라');
  insert into app.account_pass (workspace_id, starts_at, ends_at, reason, created_by_principal_id, created_at)
  select workspace_id, '2026-10-01T00:00:00Z', '2027-01-01T00:00:00Z', 'pilot', 1, '2026-10-01T00:00:00Z' from app.workspace;
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "number-group",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

/** 번호마다의 묶음과, 그 답을 얻는 동안 보낸 문장 수다. */
async function groupsOf(api: TestSql, businessNumbers: readonly string[], at = NOW) {
  const statements = { count: 0 };
  const database = drizzle({ client: api });
  const driver: TransactionDriver = {
    transaction: (work) => database.transaction((transaction) => work(new Proxy(transaction, {
      get: (target, key) => {
        if (key !== "execute") return Reflect.get(target, key, target);
        return (query: Parameters<typeof target.execute>[0]) => { statements.count += 1; return target.execute(query); };
      },
    }))),
  } as TransactionDriver;
  const facts = await createUnitOfWork(driver).run((transaction) => new DrizzleNumberGroupReader().readFacts(transaction, { businessNumbers, at }));
  return { groups: businessNumbers.map((number) => groupWorkspaceOf(facts.get(number)!)), statements: statements.count };
}

describe("사업자번호 묶음 PostgreSQL 읽기", () => {
  test("계정 넷이 겹쳐 등록한 번호의 묶음을 한 번의 조회로 읽고, 재등록·이용권 끝·운영자 결정을 그대로 따른다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const account = new DrizzleAccountRepository(drizzle({ client: api }) as unknown as AccountDatabase);
      const register = async (workspaceId: bigint, businessNumber: string) => {
        const result = await account.registerBusiness({ workspaceId, principalId: 1n, businessNumber });
        if (result.kind !== "registered") throw new Error(`등록 실패: ${result.kind}`);
        return result.business.registeredBusinessId;
      };
      const ALL = [GANA, NARAE, DAON];

      // 등록 순서 A → B → C → D. 관계없는 계정이 뒤에 등록해도 앞에서 정해진 묶음은 그대로다.
      const ganaOfA = await register(A, GANA);
      await register(A, NARAE);
      expect((await groupsOf(api, ALL)).groups).toEqual([A, A, null]);
      await register(B, NARAE);
      await register(B, DAON);
      await register(C, DAON);
      await register(D, GANA);
      expect((await groupsOf(api, [...ALL, NOBODY]))).toEqual({ groups: [A, A, B, null], statements: 1 });
      expect(await groupsOf(api, [GANA])).toEqual({ groups: [A], statements: 1 });

      // A가 가나푸드를 뺀 동안에는 D의 묶음이고, 다시 등록하면 처음 등록한 시각으로 견줘 A로 돌아온다.
      await account.revokeBusiness({ workspaceId: A, registeredBusinessId: ganaOfA, actorPrincipalId: 1n });
      expect((await groupsOf(api, [GANA])).groups).toEqual([D]);
      const again = await register(A, GANA);
      expect(again).not.toBe(ganaOfA);
      expect((await groupsOf(api, [GANA])).groups).toEqual([A]);

      // 이용권은 반열림이다. 끝나는 순간부터 B는 기본 묶음이 아니고, 취소한 이용권은 없던 것과 같다.
      await owner`update app.account_pass set ends_at = ${NOW.toString()} where workspace_id = 2`;
      expect((await groupsOf(api, [DAON], NOW.subtract({ nanoseconds: 1_000 }))).groups).toEqual([B]);
      expect((await groupsOf(api, [DAON])).groups).toEqual([C]);
      await owner`update app.account_pass set canceled_at = ${NOW.toString()}, canceled_by_principal_id = 1 where workspace_id = 3`;
      expect((await groupsOf(api, [DAON])).groups).toEqual([null]);

      // 운영자 결정은 이용권이 끝난 계정이어도, 그 번호를 등록하지 않은 계정이어도 그대로다. 취소하지 않은 가장 나중 결정이 이긴다.
      const decide = (workspaceId: bigint) => owner`
        insert into app.business_number_link (business_number, workspace_id, decided_at, decided_by_principal_id, cause)
        values (${DAON}, ${workspaceId}, ${NOW.toString()}, 1, 'link')`;
      await decide(B);
      expect((await groupsOf(api, [DAON])).groups).toEqual([B]);
      await decide(A);
      expect((await groupsOf(api, ALL))).toEqual({ groups: [A, A, A], statements: 1 });
      await owner`
        update app.business_number_link set cancelled_at = ${NOW.toString()}, cancelled_by_principal_id = 1 where workspace_id = 1`;
      expect((await groupsOf(api, [DAON])).groups).toEqual([B]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("묻는 번호가 없으면 조회하지 않는다", async () => {
    const untouched = createUnitOfWork({ transaction: (work: (transaction: object) => unknown) => work({}) } as unknown as TransactionDriver);
    expect(await untouched.run((transaction) => new DrizzleNumberGroupReader().readFacts(transaction, { businessNumbers: [], at: NOW }))).toEqual(new Map());
  });
});
