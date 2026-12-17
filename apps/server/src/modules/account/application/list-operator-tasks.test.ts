import { describe, expect, test } from "bun:test";
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { PassTaskReader } from "../../entitlement/application/pass-task-reader";
import { AccountDependencyUnavailable } from "./account-repository";
import { ListOperatorTasks, type UnsetAreaTaskSource } from "./list-operator-tasks";
import type { SharedCustomerReader } from "../../procurement/application/shared-customer-reader";
import { OperatorSharedCustomers } from "./operator-shared-customers";
import type { OperatorTaskReader } from "./operator-task-reader";

// 2026-12-11 08:02 KST
const now = Temporal.Instant.from("2026-12-10T23:02:00Z");
const clock: Clock = { now: () => now };

function fakes(calls: string[]) {
  const tasks: OperatorTaskReader = {
    newCustomers: async (page) => {
      calls.push(`new:${page.offset}:${page.limit}`);
      return { count: 1, rows: [{ workspaceId: 12n, registeredAt: Temporal.Instant.from("2026-12-09T23:00:00Z"), sameNumberCustomerCount: 1 }] };
    },
    newCustomerIds: async () => [12n],
    followUps: async (today) => {
      calls.push(`follow:${today}`);
      return {
        count: 2,
        rows: [
          { target: { kind: "firm", supplierPartyId: 9n }, nextContactOn: Temporal.PlainDate.from("2026-12-08") },
          { target: { kind: "customer", workspaceId: 5n }, nextContactOn: Temporal.PlainDate.from("2026-12-11") },
        ],
      };
    },
    describeCustomers: async (ids) => {
      calls.push(`describe:${ids.join(",")}`);
      return new Map(ids.map((id) => [id, { name: { kind: "operator", text: `고객 ${id}` }, lastContact: null }] as const));
    },
    describeFirms: async (ids, counted, limit) => {
      calls.push(`firms:${ids.join(",")}:${counted.join(",")}:${limit}`);
      return new Map([[9n, { label: "오뚜기축산", ourCustomers: [], ourCustomerCount: 0, lastContact: null }]]);
    },
  };
  const passes: PassTaskReader = {
    expiring: async (window) => {
      calls.push(`expiring:${window.today}`);
      return { count: 1, rows: [{ workspaceId: 5n, endsAt: Temporal.Instant.from("2026-12-15T15:00:00Z") }] };
    },
    expired: async () => ({ count: 0, rows: [] }),
    standing: async () => ({ active: [5n, 7n], recentlyEnded: [4n], endsAt: new Map() }),
  };
  const areas: UnsetAreaTaskSource = {
    unsetForTasks: async (input) => {
      calls.push(`unset:${input.workspaceIds.join(",")}:${input.page.offset}`);
      return { count: 0, rows: [] };
    },
  };
  return { tasks, passes, areas };
}

/** 함께 넣은 고객을 세지 않는 자리다. 요약은 `include=shared`일 때만 읽으므로 이 묶음 시험들은 부르지 않는다. */
function sharedOf(tasks: OperatorTaskReader, passes: PassTaskReader): OperatorSharedCustomers {
  const reader: SharedCustomerReader = {
    compare: async () => ({ businesses: [], pairs: [] }),
    attempts: async () => ({ total: 0, rows: [] }),
    compareFirm: async () => null,
    firmAttempts: async () => ({ total: 0, rows: [] }),
  };
  return new OperatorSharedCustomers(reader, tasks, passes, clock, 50);
}

describe("운영 할 일 묶기", () => {
  test("종류를 고르지 않으면 다섯 묶음을 종류 순서로 앞 쪽만 싣고, 0건 묶음도 수와 함께 남긴다", async () => {
    const calls: string[] = [];
    const { tasks, passes, areas } = fakes(calls);
    const view = await Effect.runPromise(new ListOperatorTasks(tasks, passes, areas, sharedOf(tasks, passes), clock, 50, 20).list({ kind: null, page: 3 }));
    expect(view.today.toString()).toBe("2026-12-11");
    expect(view.page).toBe(1);
    expect(view.groups.map((group) => [group.kind, group.count])).toEqual([
      ["new-customer", 1], ["expiring", 1], ["expired", 0], ["unset-area", 0], ["follow-up", 2],
    ]);
    expect(calls).toContain("new:0:50");
    expect(calls).toContain("follow:2026-12-11");
  });

  test("지역 정할 사업장은 이용권이 살아 있거나 새 고객인 계정만, 업체 우리 고객은 세는 고객 전부를 넘긴다", async () => {
    const calls: string[] = [];
    const { tasks, passes, areas } = fakes(calls);
    const view = await Effect.runPromise(new ListOperatorTasks(tasks, passes, areas, sharedOf(tasks, passes), clock, 50, 20).list({ kind: null, page: 1 }));
    expect(calls).toContain("unset:5,7,12:0");
    expect(calls).toContain("firms:9:5,7,4,12:20");
    const followUp = view.groups.find((group) => group.kind === "follow-up")?.items ?? [];
    expect(followUp.map((item) => item.kind === "follow-up" ? item.target.kind : null)).toEqual(["firm", "customer"]);
  });

  test("한 고객이 여러 묶음에 있어도 설명은 한 번에 읽고, 종류를 고르면 그 종류만 그 쪽으로 읽는다", async () => {
    const calls: string[] = [];
    const { tasks, passes, areas } = fakes(calls);
    await Effect.runPromise(new ListOperatorTasks(tasks, passes, areas, sharedOf(tasks, passes), clock, 50, 20).list({ kind: null, page: 1 }));
    expect(calls.filter((call) => call.startsWith("describe:"))).toEqual(["describe:12,5"]);

    const picked: string[] = [];
    const only = fakes(picked);
    const view = await Effect.runPromise(new ListOperatorTasks(only.tasks, only.passes, only.areas, sharedOf(only.tasks, only.passes), clock, 50, 20).list({ kind: "new-customer", page: 3 }));
    expect(view.page).toBe(3);
    expect(view.groups.map((group) => group.kind)).toEqual(["new-customer"]);
    expect(picked).toEqual(["new:100:50", "describe:12"]);
  });

  test("한 port라도 실패하면 의존성 실패로 닫는다", async () => {
    const { tasks, passes, areas } = fakes([]);
    const broken: PassTaskReader = { ...passes, expired: async () => { throw new Error("db down"); } };
    const failure = await Effect.runPromise(Effect.flip(new ListOperatorTasks(tasks, broken, areas, sharedOf(tasks, broken), clock, 50, 20).list({ kind: null, page: 1 })));
    expect(failure).toBeInstanceOf(AccountDependencyUnavailable);
  });
});
