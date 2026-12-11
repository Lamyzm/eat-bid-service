import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorTaskV1Operations } from "./task.operations";
import { operatorTaskListQuerySchema, operatorTaskListSchema } from "./task.resource";

const customer = { workspaceId: "12", name: { kind: "unnamed" }, lastContact: null };

describe("운영 할 일 공개 계약", () => {
  test("할 일은 operator/tasks GET 하나이고 공개 registry에 있다", () => {
    const operation = operatorTaskV1Operations.listOperatorTasks;
    expect(operation.buildPath({ path: undefined, query: {} })).toStartWith("/api/v1/operator/tasks");
    expect(publicHttpOperationRegistry.some((entry) => entry.operationId === "listOperatorTasks")).toBe(true);
  });

  test("조건은 종류 하나와 쪽이고 종류를 고르지 않아도 된다", () => {
    expect(operatorTaskListQuerySchema.parse({})).toEqual({ page: 1 });
    expect(operatorTaskListQuerySchema.parse({ kind: "follow-up", page: "2" })).toEqual({ kind: "follow-up", page: 2 });
    expect(operatorTaskListQuerySchema.safeParse({ kind: "deposit" }).success).toBe(false);
    expect(operatorTaskListQuerySchema.safeParse({ page: "0" }).success).toBe(false);
  });

  test("줄은 종류마다 그 사실만 싣고 마지막 연락에는 메모가 올 수 없다", () => {
    const list = {
      asOf: "2026-12-10T23:02:00Z",
      today: "2026-12-11",
      page: 1,
      pageSize: 50,
      groups: [
        { kind: "new-customer", count: 1, items: [{ kind: "new-customer", customer, registeredAt: "2026-12-10T00:00:00Z", sameNumberCustomerCount: 1 }] },
        { kind: "expiring", count: 1, items: [{ kind: "expiring", customer, endsAt: "2026-12-15T15:00:00Z" }] },
        { kind: "unset-area", count: 1, items: [{
          kind: "unset-area", customer, registeredBusinessId: "40", businessNumber: "1248100998", businessLabel: null, supplier: "unobserved", registeredAt: "2026-12-09T00:00:00Z",
        }] },
        { kind: "follow-up", count: 1, items: [{
          kind: "follow-up",
          target: { kind: "firm", firm: { supplierPartyId: "9", label: "오뚜기축산", ourCustomers: [{ workspaceId: "12", name: { kind: "unnamed" } }], ourCustomerCount: 1, lastContact: { writtenAt: "2026-12-09T01:00:00Z", channel: "phone" } } },
          nextContactOn: "2026-12-09",
        }] },
      ],
    };
    expect(operatorTaskListSchema.safeParse(list).success).toBe(true);
    const memo = { ...list, groups: [{ kind: "expired", count: 1, items: [{ kind: "expired", customer: { ...customer, lastContact: { writtenAt: "2026-12-09T01:00:00Z", channel: "memo" } }, endsAt: "2026-12-08T15:00:00Z" }] }] };
    expect(operatorTaskListSchema.safeParse(memo).success).toBe(false);
  });
});
