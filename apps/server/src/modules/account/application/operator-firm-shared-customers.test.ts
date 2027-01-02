import { describe, expect, test } from "bun:test";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { PassTaskReader } from "../../entitlement/application/pass-task-reader";
import type {
  SharedBusinessRecord,
  SharedCustomerReader,
  SharedFirmComparisonRecord,
} from "../../procurement/application/shared-customer-reader";
import { OperatorFirmNotCounted, OperatorFirmSharedCustomers } from "./operator-firm-shared-customers";
import { OperatorSharedCustomers } from "./operator-shared-customers";
import type { OperatorTaskReader } from "./operator-task-reader";

const now = Temporal.Instant.from("2026-12-11T03:00:00Z");
const clock: Clock = { now: () => now };
const at = (day: string) => Temporal.Instant.from(`${day}T01:00:00Z`);
const FIRM = 900n;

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

/** 세는 고객은 5(이용 중)·4(끝남)·12·7(새 고객)이다. 업체 900의 우리 고객은 12다. */
function setup(comparison: SharedFirmComparisonRecord | null) {
  const asked: { counterparts: readonly bigint[] }[] = [];
  const reader: SharedCustomerReader = {
    compare: async () => ({ businesses: [], pairs: [] }),
    attempts: async () => ({ total: 0, rows: [] }),
    compareFirm: async (input) => {
      asked.push({ counterparts: input.counterpartWorkspaceIds });
      return comparison;
    },
    firmAttempts: async () => ({
      total: 1,
      rows: [{ auctionAttemptId: 9n, openedAt: at("2026-12-08"), organizationLabel: "부산중학교", displayBidNo: "20261208001", title: "식재료" }],
    }),
  };
  const tasks = {
    newCustomerIds: async () => [12n, 7n],
    describeCustomers: async (ids: readonly bigint[]) =>
      new Map(ids.map((id) => [id, { name: { kind: "operator" as const, text: `고객 ${id} 이름` }, lastContact: null }])),
    describeFirms: async (ids: readonly bigint[], counted: readonly bigint[]) => new Map(ids.map((id) => {
      const ours = counted.includes(12n) ? [{ workspaceId: 12n, name: { kind: "operator" as const, text: "고객 12 이름" } }] : [];
      return [id, { label: "해들푸드", ourCustomers: ours, ourCustomerCount: ours.length, lastContact: null }];
    })),
  } as unknown as OperatorTaskReader;
  const passes = {
    standing: async () => ({
      active: [5n],
      recentlyEnded: [4n],
      endsAt: new Map([[5n, Temporal.Instant.from("2027-01-10T15:00:00Z")], [4n, Temporal.Instant.from("2026-12-05T15:00:00Z")]]),
    }),
  } as unknown as PassTaskReader;
  const shared = new OperatorSharedCustomers(reader, tasks, passes, clock, 50);
  return { firms: new OperatorFirmSharedCustomers(shared, reader, tasks, clock, 50), asked };
}

describe("업체와 함께 넣은 고객", () => {
  test("우리 고객은 세는 고객 가운데 그 업체 사업장을 가진 계정이고, 상태와 기간 끝을 함께 싣는다", async () => {
    const { firms } = setup(null);
    expect(await firms.ourCustomers(FIRM, now, 20)).toEqual({
      customers: [{ workspaceId: 12n, name: { kind: "operator", text: "고객 12 이름" }, standing: "new", endsAt: null }],
      count: 1,
    });
  });

  test("판의 상대에서 그 업체의 우리 고객은 빠지고, 많이 겹친 순으로 업체 쪽 투찰 수를 함께 낸다", async () => {
    const { firms, asked } = setup({
      attemptCount: 300,
      businesses: [business(51n, 5n, { attemptCount: 60, label: "여우비축산" }), business(41n, 4n), business(71n, 7n, { basis: null, attemptCount: 0 })],
      pairs: [
        { counterpartBusinessId: 41n, sharedCount: 12, lastSharedAt: at("2026-11-02") },
        { counterpartBusinessId: 51n, sharedCount: 41, lastSharedAt: at("2026-12-08") },
      ],
    });
    const board = await Effect.runPromise(firms.board(FIRM));
    expect([...asked[0]?.counterparts ?? []].sort()).toEqual([4n, 5n, 7n]);
    expect(board?.counterparts.map((row) => [row.workspaceId, row.sharedCount, row.ownAttemptCount, row.ownBasis])).toEqual([
      [5n, 41, 300, "bids"],
      [4n, 12, 300, "bids"],
    ]);
    expect(board?.counterpartCount).toBe(2);
    expect(board?.uncountableCounterparts.map((row) => row.workspaceId)).toEqual([7n]);
    expect(board?.window).toMatchObject({ fromMonth: "2026-01", throughMonth: "2026-12" });
  });

  test("한 사업자번호를 고객 둘이 등록했으면 한 곳으로 세고 두 고객을 이어서 낸다", async () => {
    const same = { businessNumber: "9000010023" };
    const { firms } = setup({
      attemptCount: 300,
      businesses: [business(51n, 5n, same), business(41n, 4n), business(71n, 7n, same)],
      pairs: [
        { counterpartBusinessId: 51n, sharedCount: 41, lastSharedAt: at("2026-12-08") },
        { counterpartBusinessId: 41n, sharedCount: 30, lastSharedAt: at("2026-11-02") },
        { counterpartBusinessId: 71n, sharedCount: 20, lastSharedAt: at("2026-12-08") },
      ],
    });
    const board = await Effect.runPromise(firms.board(FIRM));
    expect(board?.counterparts.map((row) => row.workspaceId)).toEqual([5n, 7n, 4n]);
    expect(board?.counterpartCount).toBe(2);
  });

  test("업체 쪽 투찰이 없으면 셀 수 없는 상대를 늘어놓지 않는다", async () => {
    const { firms } = setup({ attemptCount: 0, businesses: [business(71n, 7n, { basis: null, attemptCount: 0 })], pairs: [] });
    const board = await Effect.runPromise(firms.board(FIRM));
    expect(board?.uncountableCount).toBe(0);
  });

  test("업체가 없으면 판은 null이다", async () => {
    const { firms } = setup(null);
    expect(await Effect.runPromise(firms.board(FIRM))).toBeNull();
  });

  test("공고 목록은 그 업체의 우리 고객이나 세지 않는 계정을 상대로 받지 않는다", async () => {
    const { firms } = setup({ attemptCount: 3, businesses: [business(51n, 5n)], pairs: [] });
    const ours = await Effect.runPromise(firms.attempts({ supplierPartyId: FIRM, counterpartWorkspaceId: 12n, limit: 100 }));
    expect(ours).toBeInstanceOf(OperatorFirmNotCounted);
    const stranger = await Effect.runPromise(firms.attempts({ supplierPartyId: FIRM, counterpartWorkspaceId: 99n, limit: 100 }));
    expect(stranger).toBeInstanceOf(OperatorFirmNotCounted);
    const found = await Effect.runPromise(firms.attempts({ supplierPartyId: FIRM, counterpartWorkspaceId: 5n, limit: 100 }));
    expect(found).toMatchObject({ byArea: false, total: 1 });
  });
});
