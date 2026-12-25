// docker PostgreSQL이 필요한 통합 테스트이며 `value-split.integration.test.ts`와 같은 공용 harness·관행을 따른다.
// 메모리 저장소로는 볼 수 없는 것 — 여러 계정이 동시에 누른 받기의 잠금, 부분 unique index — 만 본다(ADR 0147, #1434).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";

import { accountOf, amountOf, NOW, rowOf, type Shop } from "../../fixtures/account-shops.fixture";
import { AREA_LIST } from "../../fixtures/account-values.fixture";
import { disposableDatabase, expectDenied, type TestSql } from "../../fixtures/disposable-database.fixture";
import { valueReads } from "../../fixtures/value-reads.fixture";
import type { AccountValuePurpose } from "../modules/procurement/shared/value-split/application/account-value-request";
import { AccountSplit } from "../modules/procurement/shared/value-split/application/account-split";
import { DecideAccountValues } from "../modules/procurement/shared/value-split/application/decide-account-values";
import { NoticeSplit } from "../modules/procurement/shared/value-split/application/notice-split";
import { DrizzleValueSplitStore } from "../modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-value-split-store";
import { createUnitOfWork, type TransactionDriver } from "../platform/database/unit-of-work";

/** 목록에 있는 값(8개)보다 훨씬 많은 고객이다. 계정마다 사업장이 하나이고 모델의 칸이 모두 같아, 나누지 않으면 모두 같은 값을 받는다. */
const CUSTOMERS = 60;
const AUCTION = 700n;
/** 첫 고객의 사업자번호를 함께 등록한 다른 계정이다. */
const TWIN = 90;

const shopOf = (n: number, cell = 9956): Shop => ({ id: BigInt(1000 + n), firm: BigInt(5000 + n), cell, number: String(9_000_001_000 + n) });
const twinShop: Shop = { ...shopOf(1), id: BigInt(1000 + TWIN) };

/** 둘째 고객이 가진 다른 사업장이다. */
const sibling: Shop = shopOf(91);

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "1434-notice-split",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await owner.unsafe(`
      insert into app.principal (principal_id) overriding system value values (1);
      insert into app.workspace (workspace_id, name) overriding system value select n, '지어낸 계정 ' || n from generate_series(1, ${TWIN}) n;
      insert into app.registered_business (registered_business_id, workspace_id, business_number, registered_by_principal_id) overriding system value
      select ${sibling.id}, 2, '${sibling.number}', 1 union all
      select 1000 + n, n, (9000001000 + n)::text, 1 from generate_series(1, ${CUSTOMERS}) n
      union all select ${twinShop.id}, ${TWIN}, '${twinShop.number}', 1;`);
  },
});

const transactionsOf = (api: TestSql) => createUnitOfWork(drizzle({ client: api }) as TransactionDriver);

/** 계정 하나가 자기 사업장 하나로 누르거나 조회한 결과다. 부를 때마다 새로 만들어 서버 process가 여럿인 것과 같게 한다. */
async function ask(api: TestSql, workspace: number, shop: Shop, kind: AccountValuePurpose["kind"], baseAmount = "150000"): Promise<string> {
  const decide = new DecideAccountValues(valueReads(), new NoticeSplit(transactionsOf(api), new DrizzleValueSplitStore(), { listFor: async () => AREA_LIST }));
  const values = await decide.decide({
    workspaceId: BigInt(workspace), asOf: NOW, valued: accountOf([shop], [AUCTION]), rows: [rowOf(AUCTION, baseAmount)],
    purpose: kind === "open" || kind === "receive" ? { kind, businessIds: [shop.id] } : { kind },
  });
  return amountOf(values.of(AUCTION, shop.id));
}

const everyone = Array.from({ length: CUSTOMERS }, (_, index) => index + 1);
const askAll = (api: TestSql, kind: AccountValuePurpose["kind"], cell = 9956) => Promise.all(everyone.map((n) => ask(api, n, shopOf(n, cell), kind)));

describe("공고 전체 값 나누기의 PostgreSQL 경계", () => {
  test("고객 예순 곳이 동시에 눌러도 금액이 모두 다르고, 모델을 다시 계산해도 받은 값 그대로다", async () => {
    await withDatabase(async ({ api, owner }) => {
      // 기초금액이 작아 가까운 배수가 같은 원으로 올라간다. 배수만 달리하면 금액이 겹치는 조건이다.
      const received = await askAll(api, "receive");
      expect(received.filter((amount) => !/^\d+\.\d{2}$/.test(amount))).toEqual([]);
      expect(new Set(received).size).toBe(CUSTOMERS);
      expect(await owner.unsafe(`
        select count(*)::int as lines, count(distinct amount)::int as amounts, count(distinct workspace_id)::int as accounts,
               max(assignment_sequence)::int as last, count(distinct assignment_sequence)::int as sequences, min(split_scope) as scope
          from app.value_split_assignment`)).toEqual<object[]>([
        { lines: CUSTOMERS, amounts: CUSTOMERS, accounts: CUSTOMERS, last: CUSTOMERS, sequences: CUSTOMERS, scope: "notice" },
      ]);
      for (const kind of ["open", "list", "closed", "receive"] as const) expect([kind, await askAll(api, kind, 9911)]).toEqual([kind, received]);
      expect(await owner.unsafe("select count(*)::int as lines from app.value_split_assignment")).toEqual<object[]>([{ lines: CUSTOMERS }]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("같은 사업자번호의 두 계정이 동시에 눌러도 같은 금액이고, 정정된 기초금액에서는 다시 눌러 새 금액을 받는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const [mine, twin, other] = await Promise.all([
        ask(api, 1, shopOf(1), "receive"), ask(api, TWIN, twinShop, "receive"), ask(api, 2, shopOf(2), "receive"),
      ]);
      expect(twin).toBe(mine);
      expect(other).not.toBe(mine);
      const cellsAt = (base: string) => owner.unsafe(`
        select registered_business_id::text as business, multiple_ten_thousandths as cell from app.value_split_assignment
         where base_amount = ${base} and registered_business_id <> ${shopOf(3).id} order by registered_business_id`);
      const before = [...(await cellsAt("150000.00"))];
      expect(before).toHaveLength(3);

      const corrected = "2000000";
      expect(await ask(api, 1, shopOf(1), "open", corrected)).toBe("not-received");
      // 아직 다시 누르지 않은 고객의 배수를 새 고객이 가져가지 않는다.
      const newcomer = await ask(api, 3, shopOf(3), "receive", corrected);
      const again = await Promise.all([
        ask(api, 1, shopOf(1), "receive", corrected), ask(api, TWIN, twinShop, "receive", corrected), ask(api, 2, shopOf(2), "receive", corrected),
      ]);
      expect(again[1]).toBe(again[0]);
      expect(new Set([...again, newcomer]).size).toBe(3);
      expect([...(await cellsAt("2000000.00"))]).toEqual(before);
      // 정정 전 값은 기록에 그대로 남는다.
      expect([...(await cellsAt("150000.00"))]).toEqual(before);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("같은 사업장을 동시에 여러 번 눌러도 답이 모두 같은 금액이고 배정은 하나다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const answers = await Promise.all(Array.from({ length: 6 }, () => ask(api, 1, shopOf(1), "receive")));
      expect(answers[0]).toMatch(/^\d+\.\d{2}$/u);
      expect(new Set(answers).size).toBe(1);
      expect(await owner.unsafe("select count(*)::int as lines from app.value_split_assignment")).toEqual<object[]>([{ lines: 1 }]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("한 계정 안에서만 나누는 설정으로 옮겨도 받은 값은 그대로고, 새로 연 사업장도 값을 받는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      await ask(api, 1, shopOf(1), "receive");
      const received: string = await ask(api, 2, shopOf(2), "receive");
      const shops = [shopOf(2), sibling];
      const decide = new DecideAccountValues(valueReads(), new AccountSplit(transactionsOf(api), new DrizzleValueSplitStore()));
      const values = await decide.decide({
        workspaceId: 2n, asOf: NOW, valued: accountOf(shops, [AUCTION]), rows: [rowOf(AUCTION, "150000")], purpose: { kind: "open", businessIds: shops.map((shop) => shop.id) },
      });
      const [kept, added] = shops.map((shop): string => amountOf(values.of(AUCTION, shop.id)));
      expect(kept).toBe(received);
      expect(added).toMatch(/^\d+\.\d{2}$/u);
      expect(added).not.toBe(received);
      expect(await owner.unsafe("select workspace_id::int as account, split_scope as scope, assignment_sequence as sequence from app.value_split_assignment order by value_split_assignment_id"))
        .toEqual<object[]>([{ account: 1, scope: "notice", sequence: 1 }, { account: 2, scope: "notice", sequence: 2 }, { account: 2, scope: "account", sequence: 3 }]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("계산이 틀려도 DB가 계정이 다른 두 사업장의 같은 금액과 같은 순번을 막고, 같은 사업자번호가 이어받은 값은 받아 준다", async () => {
    await withDatabase(async ({ api }) => {
      await ask(api, 1, shopOf(1), "receive");
      const store = new DrizzleValueSplitStore();
      const transactions = transactionsOf(api);
      const [first] = await transactions.run((transaction) => store.readNotice(transaction, AUCTION));
      const add = (workspace: number, changes: Partial<NonNullable<typeof first>>) => transactions.run((transaction) => store.append(transaction, {
        workspaceId: BigInt(workspace), assignedAt: NOW, ruleVersion: "notice-split-1",
        assignments: [{ ...first!, registeredBusinessId: shopOf(workspace).id, sequence: 2, ...changes }],
      }));
      const elsewhere = { amount: rowOf(AUCTION, "140000").auction.baseAmount! };
      await expectDenied("다른 계정의 같은 금액", () => add(2, {}));
      await expectDenied("다른 계정의 같은 순번", () => add(2, { ...elsewhere, sequence: 1 }));
      await add(TWIN, { reason: "shared" });
      await add(2, { ...elsewhere, sequence: 3 });
      // 한 계정 안에서만 나눈 배정은 다른 계정과 금액이 같아도 된다(ADR 0142). 두 범위의 기록이 한 표에 함께 있다.
      await add(3, { scope: "account", sequence: 1 });
      expect((await transactions.run((transaction) => store.readNotice(transaction, AUCTION))).map((line) => [line.workspaceId, line.reason, line.scope])).toEqual([
        [1n, "own", "notice"], [BigInt(TWIN), "shared", "notice"], [2n, "own", "notice"], [3n, "own", "account"],
      ]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
