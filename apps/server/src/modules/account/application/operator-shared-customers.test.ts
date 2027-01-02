import { describe, expect, test } from "bun:test";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { PassTaskReader } from "../../entitlement/application/pass-task-reader";
import type {
  SharedBusinessRecord,
  SharedComparisonRecord,
  SharedCustomerReader,
} from "../../procurement/application/shared-customer-reader";
import {
  OperatorCustomerNotFound,
  OperatorSharedBusinessNotFound,
  OperatorSharedCustomers,
  OperatorSharedSelfCounterpart,
  counterpartFirms,
  perBusinessNumber,
} from "./operator-shared-customers";
import type { OperatorTaskReader } from "./operator-task-reader";

const now = Temporal.Instant.from("2026-12-11T03:00:00Z");
const clock: Clock = { now: () => now };

function business(id: bigint, workspaceId: bigint, partial: Partial<SharedBusinessRecord> = {}): SharedBusinessRecord {
  return {
    registeredBusinessId: id,
    workspaceId,
    businessNumber: `12481${String(id).padStart(5, "0")}`,
    supplierPartyId: id + 1000n,
    label: `상호 ${id}`,
    basis: "bids",
    attemptCount: 100,
    ...partial,
  };
}

const at = (day: string) => Temporal.Instant.from(`${day}T01:00:00Z`);

function setup(comparison: SharedComparisonRecord, known: readonly bigint[] = [12n, 5n, 7n, 4n]) {
  const asked: { targets: readonly bigint[]; counterparts: readonly bigint[]; from: string }[] = [];
  const reader: SharedCustomerReader = {
    compare: async (input) => {
      asked.push({
        targets: input.targetWorkspaceIds,
        counterparts: input.counterpartWorkspaceIds,
        from: input.window.openedFrom.toString(),
      });
      return comparison;
    },
    attempts: async () => ({
      total: 1,
      rows: [{ auctionAttemptId: 9n, openedAt: at("2026-12-08"), organizationLabel: "부산중학교", displayBidNo: "20261208001", title: "식재료" }],
    }),
    compareFirm: async () => null,
    firmAttempts: async () => ({ total: 0, rows: [] }),
  };
  const tasks = {
    newCustomerIds: async () => [12n, 7n],
    describeCustomers: async (ids: readonly bigint[]) =>
      new Map(ids.filter((id) => known.includes(id)).map((id) => [id, { name: { kind: "operator" as const, text: `고객 ${id} 이름` }, lastContact: null }])),
  } as unknown as OperatorTaskReader;
  const passes = {
    standing: async () => ({ active: [5n], recentlyEnded: [4n], endsAt: new Map() }),
  } as unknown as PassTaskReader;
  return { shared: new OperatorSharedCustomers(reader, tasks, passes, clock, 50), asked };
}

describe("사업자번호마다 한 곳으로 묶기", () => {
  const rows = ["a", "b", "a", "c"].map((businessNumber, order) => ({ businessNumber, order }));

  test("같은 번호의 줄을 처음 나온 자리에 이어 놓고 서로 다른 번호의 수를 센다", () => {
    const { rows: shown, count } = perBusinessNumber(rows, 4);
    expect(shown.map((row) => row.order)).toEqual([0, 2, 1, 3]);
    expect(count).toBe(3);
  });

  test("상한에 걸리는 곳은 계정을 나누지 않고 통째로 빼며, 수는 모두 센다", () => {
    expect(perBusinessNumber(rows, 1)).toEqual({ rows: [], count: 3 });
    expect(perBusinessNumber(rows, 3).rows.map((row) => row.order)).toEqual([0, 2, 1]);
  });

  test("한 계정으로 이미 센 번호는 셀 수 없는 상대에 또 나오지 않는다", () => {
    const { counted, uncountable } = counterpartFirms([rows[0]!], rows.slice(1), 1);
    expect([counted.count, uncountable.count]).toEqual([1, 2]);
    expect(uncountable.rows.map((row) => row.businessNumber)).toEqual(["b"]);
  });
});

describe("함께 넣은 고객 묶기", () => {
  test("세는 고객은 이용 중·끝난 지 14일 안·새 고객이고, 창은 이번 달을 포함한 KST 12개 달이다", async () => {
    const { shared, asked } = setup({ businesses: [], pairs: [] });
    const counted = await shared.counted(now);
    expect([...counted.entries()]).toEqual([[4n, "ended"], [12n, "new"], [7n, "new"], [5n, "active"]]);
    await shared.summaries([12n], now, counted);
    expect(asked[0]).toEqual({ targets: [12n], counterparts: [4n, 12n, 7n, 5n], from: "2025-12-31T15:00:00Z" });
  });

  test("새 고객 요약은 가장 많이 겹친 상대 하나와 나머지 수를 내고, 셀 수 없는 상대는 따로 센다", async () => {
    const { shared } = setup({
      businesses: [
        business(31n, 12n, { attemptCount: 212 }),
        business(51n, 5n, { attemptCount: 60, label: "여우비축산" }),
        business(41n, 4n, { attemptCount: 40 }),
        business(71n, 7n, { basis: null, attemptCount: 0 }),
      ],
      pairs: [
        { targetBusinessId: 31n, counterpartBusinessId: 41n, sharedCount: 12, lastSharedAt: at("2026-11-02") },
        { targetBusinessId: 31n, counterpartBusinessId: 51n, sharedCount: 41, lastSharedAt: at("2026-12-08") },
      ],
    });
    const summaries = await shared.summaries([12n], now, await shared.counted(now));
    const summary = summaries.get(12n);
    expect(summary?.state).toBe("counted");
    if (summary?.state !== "counted") return;
    expect(summary.top).toMatchObject({
      workspaceId: 5n,
      standing: "active",
      label: "여우비축산",
      sharedCount: 41,
      ownAttemptCount: 212,
      counterpartAttemptCount: 60,
      ownBasis: "bids",
      counterpartBasis: "bids",
      name: { kind: "operator", text: "고객 5 이름" },
    });
    expect(summary.top?.lastSharedOn.toString()).toBe("2026-12-08");
    expect(summary.otherCount).toBe(1);
    expect(summary.uncountableCount).toBe(1);
  });

  test("대상 고객의 사업장이 모두 셀 수 없으면 0건이 아니라 셀 수 없음이다", async () => {
    const { shared } = setup({ businesses: [business(31n, 12n, { basis: null, attemptCount: 0 }), business(51n, 5n)], pairs: [] });
    const summaries = await shared.summaries([12n], now, await shared.counted(now));
    expect(summaries.get(12n)).toEqual({ state: "uncountable" });
  });

  test("겹친 상대가 없으면 상대 없이 0이고, 같은 업체(업체 번호나 사업자번호가 같음)인 셀 수 없는 상대는 세지 않는다", async () => {
    const { shared } = setup({
      businesses: [
        business(31n, 12n),
        business(51n, 5n, { basis: null, attemptCount: 0, supplierPartyId: 1031n }),
        // 업체를 못 찾았어도 사업자번호가 같으면 같은 업체다.
        business(41n, 4n, { basis: null, attemptCount: 0, supplierPartyId: null, businessNumber: "1248100031" }),
      ],
      pairs: [],
    });
    const summaries = await shared.summaries([12n], now, await shared.counted(now));
    expect(summaries.get(12n)).toEqual({ state: "counted", top: null, otherCount: 0, uncountableCount: 0 });
  });

  test("나머지와 셀 수 없음은 사업장이 아니라 고객 수다", async () => {
    const { shared } = setup({
      businesses: [
        business(31n, 12n, { attemptCount: 212 }),
        business(51n, 5n),
        business(52n, 5n),
        business(41n, 4n),
        business(71n, 7n, { basis: null, attemptCount: 0 }),
        business(72n, 7n, { basis: null, attemptCount: 0 }),
      ],
      pairs: [
        { targetBusinessId: 31n, counterpartBusinessId: 51n, sharedCount: 41, lastSharedAt: at("2026-12-08") },
        { targetBusinessId: 31n, counterpartBusinessId: 52n, sharedCount: 30, lastSharedAt: at("2026-12-08") },
        { targetBusinessId: 31n, counterpartBusinessId: 41n, sharedCount: 12, lastSharedAt: at("2026-11-02") },
      ],
    });
    const summary = (await shared.summaries([12n], now, await shared.counted(now))).get(12n);
    expect(summary).toMatchObject({ state: "counted", otherCount: 1, uncountableCount: 1 });
  });

  test("기준은 쪽마다 따로 싣고, 같은 수면 상대 쪽 비율이 큰 쪽이 먼저이며, 셀 수 없는 상대는 이름과 함께 낸다", async () => {
    const { shared } = setup({
      businesses: [
        business(31n, 12n, { basis: "areas" }),
        business(51n, 5n, { attemptCount: 200 }),
        business(41n, 4n, { attemptCount: 20 }),
        business(71n, 7n, { basis: null, attemptCount: 0 }),
      ],
      pairs: [
        { targetBusinessId: 31n, counterpartBusinessId: 51n, sharedCount: 10, lastSharedAt: at("2026-12-01") },
        { targetBusinessId: 31n, counterpartBusinessId: 41n, sharedCount: 10, lastSharedAt: at("2026-12-02") },
      ],
    });
    const view = await Effect.runPromise(shared.forCustomer(12n));
    expect(String(view.window.fromMonth)).toBe("2026-01");
    expect(String(view.window.throughMonth)).toBe("2026-12");
    expect(view.businesses).toHaveLength(1);
    const [only] = view.businesses;
    expect(only?.basis).toBe("areas");
    expect(only?.counterparts.map((counterpart) => [counterpart.registeredBusinessId, counterpart.ownBasis, counterpart.counterpartBasis, counterpart.standing]))
      .toEqual([[41n, "areas", "bids", "ended"], [51n, "areas", "bids", "active"]]);
    expect(only?.counterpartCount).toBe(2);
    expect(only?.uncountableCount).toBe(1);
    expect(only?.uncountableCounterparts).toEqual([
      { workspaceId: 7n, name: { kind: "operator", text: "고객 7 이름" }, standing: "new", registeredBusinessId: 71n, businessNumber: "1248100071" },
    ]);
  });

  test("없는 고객·남의 사업장·자기 자신을 상대로 한 공고 목록은 실패로 가른다", async () => {
    const { shared } = setup({ businesses: [business(31n, 12n), business(51n, 5n)], pairs: [] });
    expect(await Effect.runPromise(Effect.flip(shared.forCustomer(99n)))).toBeInstanceOf(OperatorCustomerNotFound);
    expect(await Effect.runPromise(Effect.flip(shared.attempts({ workspaceId: 12n, registeredBusinessId: 31n, counterpartWorkspaceId: 12n, limit: 500 }))))
      .toBeInstanceOf(OperatorSharedSelfCounterpart);
    expect(await Effect.runPromise(Effect.flip(shared.attempts({ workspaceId: 12n, registeredBusinessId: 51n, counterpartWorkspaceId: 5n, limit: 500 }))))
      .toBeInstanceOf(OperatorSharedBusinessNotFound);
    // 세는 고객이 아닌 상대(없는 계정·오래전에 끝난 고객)는 0건 목록이 아니라 없는 상대다.
    expect(await Effect.runPromise(Effect.flip(shared.attempts({ workspaceId: 12n, registeredBusinessId: 31n, counterpartWorkspaceId: 99n, limit: 500 }))))
      .toBeInstanceOf(OperatorCustomerNotFound);
    const found = await Effect.runPromise(shared.attempts({ workspaceId: 12n, registeredBusinessId: 31n, counterpartWorkspaceId: 5n, limit: 500 }));
    expect(found).toMatchObject({ basis: "bids", byArea: false, total: 1 });
    expect(found.rows[0]?.organizationLabel).toBe("부산중학교");
  });
});
