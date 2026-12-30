// docker PostgreSQL이 필요한 통합 테스트이며 `result-seen-cursor.integration.test.ts`와 같은 공용 harness·관행을 따른다.
// 메모리 저장소로는 볼 수 없는 것 — 추가 전용 표의 제약, 동시에 처음 연 요청의 잠금, 읽은 값의 글자 표현 — 만 본다.
import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";
import { drizzle } from "drizzle-orm/postgres-js";

import { disposableDatabase, expectDenied, type TestSql } from "../../fixtures/disposable-database.fixture";
import { learnedModel } from "../../fixtures/get-my-bid-board.fixture";
import { firmRoundOf } from "../../fixtures/per-firm-readers";
import { valueReads } from "../../fixtures/value-reads.fixture";
import { marketPickWindowOf } from "../modules/procurement/application/decide-market-pick";
import type { LearnedPickDecision, WorkspaceLearnedPick } from "../modules/procurement/application/decide-learned-pick";
import { kstMonth } from "../modules/procurement/domain/kst-month";
import type { MarketRound } from "../modules/procurement/domain/market-position-pick";
import type { DecideAccountValuesInput } from "../modules/procurement/shared/value-split/application/account-value-request";
import { DecideAccountValues } from "../modules/procurement/shared/value-split/application/decide-account-values";
import type { ValueSplitAssignment } from "../modules/procurement/shared/value-split/application/value-split-store";
import { DrizzleValueSplitStore } from "../modules/procurement/shared/value-split/infrastructure/drizzle/drizzle-value-split-store";
import { createUnitOfWork, type TransactionDriver } from "../platform/database/unit-of-work";

/** 계정 1은 사업장 열 곳, 계정 2는 계정 1의 첫 사업장과 같은 사업자번호 한 곳이다. 번호는 지어낸 값이다. */
const seed = `
  insert into app.principal (principal_id) overriding system value values (1), (2);
  insert into app.workspace (workspace_id, name) overriding system value values (1, '첫 계정'), (2, '둘째 계정');
  insert into app.registered_business (registered_business_id, workspace_id, business_number, registered_by_principal_id)
  overriding system value
  select 20 + n, 1, (9000000000 + n)::text, 1 from generate_series(1, 10) n
  union all select 91, 2, '9000000001', 2;
`;

const { withDatabase, expectOwnedContainersCleanedUp } = disposableDatabase({
  task: "value-split",
  migrationApplyCount: 1,
  seed: async (owner) => { await owner.unsafe(seed); },
});

const NOW = Temporal.Instant.from("2026-12-06T01:00:00.123456Z");
const NINETY = bidRate(canonicalDecimal("90.000", 3));
const market = Array.from({ length: 80 }, (_, index) => firmRoundOf({
  competitorRatios: [0.991 + (index % 7) / 1000, 0.997 + (index % 5) / 2000, 1.003].map((ratio) => ratio.toFixed(6)),
} as unknown as MarketRound, index));

function decisionOf(supplierPartyId: bigint, cell: number, auctions: readonly bigint[]): LearnedPickDecision {
  return {
    kind: "on", supplierPartyId, linked: true,
    values: {
      valueBuild: { buildId: 900n, computedAt: NOW },
      byAuction: new Map(auctions.map((id) => [id, { kind: "value" as const, multipleTenThousandths: cell, memoryRounds: 412, model: learnedModel }])),
    },
    fallback: {
      kind: "not-applicable", method: "market-position-pick" as never, window: marketPickWindowOf(kstMonth("2026-12")),
      reasons: ["market-rounds-below-minimum"], marketRounds: 3,
    },
  };
}

function inputOf(shopNumbers: readonly number[], auctions: readonly bigint[], cell = 9956, baseAmount = "1234567.00"): DecideAccountValuesInput {
  const businesses = shopNumbers.map((n, index) => ({
    registeredBusinessId: BigInt(20 + n), supplierPartyId: BigInt(500 + n), order: index + 1, businessNumber: String(9_000_000_000 + n),
  }));
  const valued: WorkspaceLearnedPick = {
    businesses,
    firms: new Map(businesses.map((business) => [business.supplierPartyId, decisionOf(business.supplierPartyId, cell, auctions)])),
    rounds: new Map(businesses.map((business) => [business.supplierPartyId, market])),
  };
  return {
    workspaceId: 1n, asOf: NOW, valued, purpose: { kind: "open", businessIds: businesses.map((business) => business.registeredBusinessId) },
    rows: auctions.map((auctionAttemptId) => ({
      auction: { auctionAttemptId, baseAmount: krw(canonicalDecimal(baseAmount, 2)), floorRate: NINETY },
      access: { kind: "granted" }, rule: null,
    })),
  };
}

const TEN = Array.from({ length: 10 }, (_, index) => index + 1);
const transactionsOf = (api: TestSql) => createUnitOfWork(drizzle({ client: api }) as TransactionDriver);
const splitOn = (api: TestSql) => new DecideAccountValues(transactionsOf(api), new DrizzleValueSplitStore(), valueReads(), true);

async function amountsOf(api: TestSql, input: DecideAccountValuesInput): Promise<string[]> {
  const values = await splitOn(api).decide(input);
  return input.rows.flatMap((row) => input.valued.businesses.map((business) => {
    const value = values.of(row.auction.auctionAttemptId, business.registeredBusinessId);
    if (value.kind !== "value") throw new Error(`값을 기대했는데 ${value.kind}이다`);
    return value.position.amount.amount;
  }));
}

/** 계정 2의 유일한 사업장으로 묻는다. 사업자번호는 계정 1의 첫 사업장과 같다. */
function secondAccountInput(auctions: readonly bigint[], cell: number): DecideAccountValuesInput {
  const input = inputOf([1], auctions, cell);
  return {
    ...input, workspaceId: 2n, purpose: { kind: "open", businessIds: [91n] },
    valued: { ...input.valued, businesses: input.valued.businesses.map((business) => ({ ...business, registeredBusinessId: 91n })) },
  };
}

const query = { workspaceId: 1n, businessNumbers: ["9000000001"], auctionAttemptIds: [1n, 2n, 3n] };

describe("값 나누기 배정 PostgreSQL 경계", () => {
  test("동시에 처음 연 요청 여덟이 같은 값을 받고 사업장마다 한 줄만 남으며 모델 값이 바뀌어도 그대로다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const results = await Promise.all(Array.from({ length: 8 }, () => amountsOf(api, inputOf(TEN, [1n, 2n]))));
      for (const result of results) expect(result).toEqual(results[0]!);
      expect(new Set(results[0]!.slice(0, 10)).size).toBe(10);
      expect(await owner.unsafe("select count(*)::int as lines, count(distinct (auction_attempt_id, amount))::int as amounts from app.value_split_assignment"))
        .toEqual<object[]>([{ lines: 20, amounts: 20 }]);
      expect(await amountsOf(api, inputOf(TEN, [1n, 2n], 9911))).toEqual(results[0]!);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("사업장마다 따로, 동시에 공고를 열어도 금액이 겹치지 않고 번호가 빠짐없이 이어진다", async () => {
    await withDatabase(async ({ api, owner }) => {
      await Promise.all(TEN.map((n) => splitOn(api).decide({ ...inputOf(TEN, [1n, 2n]), purpose: { kind: "open", businessIds: [BigInt(20 + n)] } })));
      expect(await owner.unsafe(`
        select auction_attempt_id::int as auction, count(distinct amount)::int as amounts, array_agg(assignment_sequence order by assignment_sequence) as sequence
          from app.value_split_assignment group by auction_attempt_id order by auction_attempt_id`)).toEqual<object[]>([
        { auction: 1, amounts: 10, sequence: TEN }, { auction: 2, amounts: 10, sequence: TEN },
      ]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("같은 사업자번호의 두 계정이 동시에 처음 열어도 서로 기다리다 멈추지 않고 같은 배수를 받는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const auctions = [1n, 2n, 3n];
      await Promise.all(auctions.flatMap((id) => [
        splitOn(api).decide(inputOf([1], [id])), splitOn(api).decide(secondAccountInput([id], 9931)),
      ]));
      expect(await owner.unsafe(`
        select auction_attempt_id::int as auction, count(*)::int as lines, count(distinct multiple_ten_thousandths)::int as multiples
          from app.value_split_assignment group by auction_attempt_id order by auction_attempt_id`))
        .toEqual<object[]>(auctions.map((id) => ({ auction: Number(id), lines: 2, multiples: 1 })));
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("나중에 등록한 사업장은 남은 금액을 받고, 기초금액이 정정되면 새 금액도 사업장마다 다르며 앞선 기록은 그대로다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const before = await amountsOf(api, inputOf(TEN.slice(0, 4), [1n]));
      const after = await amountsOf(api, inputOf(TEN, [1n]));
      expect(after.slice(0, 4)).toEqual(before);
      expect(new Set(after).size).toBe(10);
      // 1만 원이면 한 칸이 1원보다 작아 다른 배수도 같은 금액으로 올라간다.
      const corrected = await amountsOf(api, inputOf(TEN, [1n], 9956, "10000.00"));
      expect(new Set(corrected).size).toBe(10);
      expect(await amountsOf(api, inputOf(TEN, [1n], 9911, "10000.00"))).toEqual(corrected);
      expect(await amountsOf(api, inputOf(TEN, [1n]))).toEqual(after);
      expect(await owner.unsafe(`
        select base_amount::text as base, count(*)::int as lines, array_agg(assignment_sequence order by value_split_assignment_id) as sequence
          from app.value_split_assignment group by base_amount order by base_amount`)).toEqual<object[]>([
        { base: "10000.00", lines: 10, sequence: TEN }, { base: "1234567.00", lines: 10, sequence: TEN },
      ]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("적은 배정이 같은 뜻으로 되돌아오고 문장 하나의 한도를 넘는 줄도 모두 적힌다", async () => {
    await withDatabase(async ({ api, owner }) => {
      const store = new DrizzleValueSplitStore();
      const transactions = transactionsOf(api);
      const assignment: ValueSplitAssignment = {
        registeredBusinessId: 21n, auctionAttemptId: 3n, baseAmount: krw(canonicalDecimal("1234567.00", 2)), sequence: 1, floorRate: NINETY,
        cell: 9956, amount: krw(canonicalDecimal("1106222.00", 2)), reason: "next", method: "market-pick", methodVersion: "k2-1+split-1",
        basisPeriod: "2026-09~2026-11", basisObservedThrough: NOW, basisCount: 80, basisSupplierPartyId: 502n,
        expectation: { winRatio: canonicalDecimal("0.01234567", 8), firstCell: 9956, firstWinRatio: canonicalDecimal("0.02345678", 8), roundCount: 80 },
      };
      const many = Array.from({ length: 4500 }, (_, index) => ({ ...assignment, auctionAttemptId: BigInt(10_000 + index), basisPeriod: null, basisObservedThrough: null, basisCount: null, basisSupplierPartyId: null, expectation: { winRatio: null, firstCell: null, firstWinRatio: null, roundCount: null } }));
      await transactions.run((transaction) => store.append(transaction, { workspaceId: 1n, assignedAt: NOW, ruleVersion: "split-1", assignments: [assignment, ...many] }));
      const state = await transactions.run((transaction) => store.read(transaction, query));
      expect(state.assignments).toEqual([{ ...assignment, assignmentId: state.assignments[0]!.assignmentId, workspaceId: 1n, businessNumber: "9000000001" }]);
      expect(state.shownAuctionIds.size).toBe(0);
      expect(await owner.unsafe("select count(*)::int as lines from app.value_split_assignment")).toEqual<object[]>([{ lines: 4501 }]);
      // 계산이 틀려도 같은 계정의 둘째 사업장이 같은 금액을 받지 못한다.
      await expectDenied("같은 공고의 같은 금액", () => transactions.run((transaction) => store.append(transaction, {
        workspaceId: 1n, assignedAt: NOW, ruleVersion: "split-1", assignments: [{ ...assignment, registeredBusinessId: 22n }],
      })));
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("번호를 적는 버전의 줄은 번호마다 한 장이고, 번호를 적지 않는 앞 버전의 줄은 같은 표에 그대로 들어간다", async () => {
    await withDatabase(async ({ api }) => {
      // 기대 낙찰 열은 적지 않는다. 앞 버전만 쓰는 열이라 새 버전은 비워 둔다.
      const insert = (line: { workspace?: number; business?: number; number?: string | null; sequence?: number; amount?: string; base?: string; rule?: string; bids?: number | null }) => api`
        insert into app.value_split_assignment (workspace_id, registered_business_id, business_number, auction_attempt_id, base_amount, assignment_sequence,
          ordering_bid_count, floor_rate, multiple_ten_thousandths, amount, reason, method, method_version, rule_version, assigned_at)
        values (${line.workspace ?? 1}, ${line.business ?? 21}, ${line.number === undefined ? "9000000001" : line.number}, 1, ${line.base ?? "1234567.00"},
          ${line.sequence ?? 1}, ${line.bids === undefined ? 12 : line.bids}, 90, 9956, ${line.amount ?? "1106222.00"}, 'own', 'learned', 'k2-1',
          ${line.rule ?? "split-2"}, now())`;
      const second = { business: 22, number: "9000000002", sequence: 2, amount: "1106333.00" };
      await insert({});
      await insert(second);
      // 같은 번호는 다른 계정의 묶음에서 순번과 금액이 모두 달라도 둘째 장을 받지 못한다. 기초금액이 정정되면 새 장이다.
      await expectDenied("번호의 둘째 장", () => insert({ workspace: 2, business: 91, sequence: 3, amount: "1106444.00" }));
      await insert({ base: "1300000.00" });
      // 다른 묶음은 같은 공고에서 같은 순번과 금액을 쓸 수 있고, 같은 묶음은 어느 쪽도 겹치지 못한다.
      await insert({ workspace: 2, business: 91, number: "9000000003" });
      await expectDenied("같은 묶음의 같은 금액", () => insert({ ...second, business: 24, number: "9000000004", sequence: 3 }));
      await expectDenied("같은 묶음의 같은 순번", () => insert({ ...second, business: 24, number: "9000000004", amount: "1106555.00" }));

      await expectDenied("번호 없는 새 버전", () => insert({ business: 25, number: null, sequence: 5, amount: "1106666.00" }));
      await expectDenied("열 자리가 아닌 번호", () => insert({ business: 25, number: "900000000", sequence: 5, amount: "1106666.00" }));
      await expectDenied("음수 투찰 수", () => insert({ business: 25, number: "9000000005", sequence: 5, amount: "1106666.00", bids: -1 }));
      // 앞 버전은 번호를 적지 않는다. 같은 번호를 등록한 두 계정이 한 줄씩 받는 규칙이 새 표에서도 그대로 선다.
      for (const [workspace, business] of [[1, 26], [2, 91]] as const) {
        await insert({ workspace, business, number: null, bids: null, base: "1400000.00", rule: "split-1" });
      }
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);

  test("다른 계정의 배정은 같은 사업자번호가 받은 것만 읽고, 켜기 전에 업체 값을 본 공고만 이미 본 공고로 읽는다", async () => {
    await withDatabase(async ({ api, owner }) => {
      await amountsOf(api, secondAccountInput([1n], 9931));
      const read = () => transactionsOf(api).run((transaction) => new DrizzleValueSplitStore().read(transaction, query));
      const first = await read();
      expect(first.assignments).toEqual([]);
      expect(first.elsewhere).toMatchObject([{ workspaceId: 2n, registeredBusinessId: 91n, businessNumber: "9000000001", cell: 9931 }]);
      const others = await transactionsOf(api).run((transaction) => new DrizzleValueSplitStore().read(transaction, { ...query, businessNumbers: ["9000000002"] }));
      expect(others.elsewhere).toEqual([]);
      await amountsOf(api, inputOf(TEN, [1n]));
      expect((await read()).assignments.every((assignment) => assignment.workspaceId === 1n)).toBe(true);

      await owner.unsafe(`
        insert into app.bid_display_record (workspace_id, auction_attempt_id, supplier_party_id, method, method_version, floor_rate,
          first_base_relative_rate, first_served_at, last_served_at)
        values (1, 2, 501, 'learned', 'k2-1', 90, 89.6, now(), now()),
               (1, 3, null, 'national-rule', 'r-1', 90, 89.6, now(), now()),
               (2, 1, 501, 'learned', 'k2-1', 90, 89.6, now(), now())`);
      expect([...(await read()).shownAuctionIds]).toEqual([2n]);
    });
    await expectOwnedContainersCleanedUp();
  }, 300_000);
});
