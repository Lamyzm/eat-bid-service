import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorSharedCustomerV1Operations } from "./shared-customer.operations";
import {
  operatorCustomerSharedCustomersSchema,
  operatorSharedAttemptsQuerySchema,
  operatorSharedAttemptsSchema,
  operatorSharedSummarySchema,
} from "./shared-customer.resource";
import { operatorTaskListQuerySchema } from "./task.resource";

const counterpart = {
  customer: { workspaceId: "5", name: { kind: "unnamed" }, standing: "active" },
  registeredBusinessId: "51",
  businessNumber: "1248100998",
  label: "오뚜기축산",
  sharedCount: 41,
  ownAttemptCount: 212,
  counterpartAttemptCount: 60,
  ownBasis: "bids",
  counterpartBasis: "areas",
  lastSharedOn: "2026-12-08",
};

const window = { fromMonth: "2026-01", throughMonth: "2026-12" };

describe("함께 넣은 고객 공고 계약", () => {
  test("고객 판과 함께 넣은 공고는 고객 아래 GET 둘이고 공개 registry에 있다", () => {
    const board = operatorSharedCustomerV1Operations.listOperatorCustomerSharedCustomers;
    const attempts = operatorSharedCustomerV1Operations.listOperatorSharedAttempts;
    expect(board.buildPath({ path: { workspaceId: "12" }, query: undefined })).toBe("/api/v1/operator/customers/12/shared-customers");
    expect(attempts.buildPath({ path: { workspaceId: "12", businessId: "31" }, query: { with: "5" } }))
      .toBe("/api/v1/operator/customers/12/businesses/31/shared-attempts?with=5");
    const ids = publicHttpOperationRegistry.map((entry) => entry.operationId);
    expect(ids).toContain("listOperatorCustomerSharedCustomers");
    expect(ids).toContain("listOperatorSharedAttempts");
  });

  test("할 일은 include=shared를 보낼 때만 새 고객 줄에 요약을 싣는다 — 옛 화면은 이 값을 보내지 않는다", () => {
    expect(operatorTaskListQuerySchema.parse({ include: "shared" })).toEqual({ include: "shared", page: 1 });
    expect(operatorTaskListQuerySchema.safeParse({ include: "all" }).success).toBe(false);
  });

  test("요약은 셀 수 없음과 0건을 가르고, 셀 수 있으면 상대 하나와 나머지 수를 낸다", () => {
    expect(operatorSharedSummarySchema.safeParse({ state: "uncountable" }).success).toBe(true);
    expect(operatorSharedSummarySchema.safeParse({ state: "counted", top: null, otherCount: 0, uncountableCount: 0 }).success).toBe(true);
    expect(operatorSharedSummarySchema.safeParse({ state: "counted", top: counterpart, otherCount: 1, uncountableCount: 2 }).success).toBe(true);
    // 0건 상대는 줄이 아니다. 셀 수 없음에 수를 붙이지 않는다.
    expect(operatorSharedSummarySchema.safeParse({ state: "counted", top: { ...counterpart, sharedCount: 0 }, otherCount: 0, uncountableCount: 0 }).success).toBe(false);
    expect(operatorSharedSummarySchema.safeParse({ state: "uncountable", otherCount: 0 }).success).toBe(false);
  });

  test("고객 판은 기간을 함께 내고 셀 수 없는 사업장은 기준이 null이다", () => {
    const board = {
      asOf: "2026-12-11T03:00:00Z",
      window,
      businesses: [
        { registeredBusinessId: "31", basis: "bids", attemptCount: 212, counterparts: [counterpart], counterpartCount: 1,
          uncountableCounterparts: [{ customer: { workspaceId: "7", name: { kind: "unnamed" }, standing: "new" }, registeredBusinessId: "71", businessNumber: "9000000049" }],
          uncountableCount: 1 },
        { registeredBusinessId: "32", basis: null, attemptCount: 0, counterparts: [], counterpartCount: 0, uncountableCounterparts: [], uncountableCount: 0 },
      ],
    };
    expect(operatorCustomerSharedCustomersSchema.safeParse(board).success).toBe(true);
    expect(operatorCustomerSharedCustomersSchema.safeParse({ ...board, window: undefined }).success).toBe(false);
  });

  test("함께 넣은 공고는 상대 고객 번호가 있어야 하고 전체 수와 계산 기준을 함께 낸다", () => {
    expect(operatorSharedAttemptsQuerySchema.safeParse({}).success).toBe(false);
    expect(operatorSharedAttemptsQuerySchema.safeParse({ with: "0" }).success).toBe(false);
    const list = {
      asOf: "2026-12-11T03:00:00Z",
      window,
      basis: "areas",
      byArea: true,
      total: 41,
      attempts: [{ auctionAttemptId: "9", openedAt: "2026-12-08T01:00:00Z", organizationLabel: "부산중학교", displayBidNo: null, title: null }],
    };
    expect(operatorSharedAttemptsSchema.safeParse(list).success).toBe(true);
    expect(operatorSharedAttemptsSchema.safeParse({ ...list, total: -1 }).success).toBe(false);
  });
});
