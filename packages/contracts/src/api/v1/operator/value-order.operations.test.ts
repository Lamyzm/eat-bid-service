import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorValueOrderV1Operations } from "./value-order.operations";
import {
  operatorValueOrderAssignmentSchema,
  operatorValueOrderNoticesQuerySchema,
  operatorValueOrderNoticeSchema,
} from "./value-order.resource";

const assignment = {
  registeredBusinessId: "31",
  businessNumber: "0000000015",
  label: "해들푸드",
  mainArea: null,
  sequence: 1,
  firstAssignedAt: "2026-12-05T01:02:03Z",
  value: { rate: { value: "88.6200", unit: "percentage-points" }, amount: { amount: "4431000.00", currency: "KRW" } },
  earlierAmounts: [],
  expectedWinRatio: "0.023100",
  firstExpectedWinRatio: "0.023100",
  changePercent: 0,
  expectedRoundCount: 412,
  result: "not-bid",
  bid: null,
};

describe("값 배정 순서 공개 계약", () => {
  test("집계와 공고 목록은 운영자 아래 GET 둘이고 공개 registry에 있다", () => {
    const { getOperatorValueOrderBoard: board, listOperatorValueOrderNotices: notices } = operatorValueOrderV1Operations;
    expect(board.buildPath({ path: undefined, query: { month: "2026-12" } })).toBe("/api/v1/operator/value-orders?month=2026-12");
    expect(notices.buildPath({ path: undefined, query: { month: "2026-12", areaId: "7", opened: "multiple", offset: 12, limit: 20 } }))
      .toStartWith("/api/v1/operator/value-orders/notices?");
    const ids = publicHttpOperationRegistry.map((entry) => entry.operationId);
    expect(ids).toContain("getOperatorValueOrderBoard");
    expect(ids).toContain("listOperatorValueOrderNotices");
  });

  test("공고 목록은 조건이 없으면 모든 공고의 첫 12건이고 모르는 조건은 거절한다", () => {
    expect(operatorValueOrderNoticesQuerySchema.parse({})).toEqual({ opened: "all", offset: 0, limit: 12 });
    expect(operatorValueOrderNoticesQuerySchema.safeParse({ limit: 51 }).success).toBe(false);
    expect(operatorValueOrderNoticesQuerySchema.safeParse({ customerId: "3" }).success).toBe(false);
  });

  test("기대를 저장하지 못한 배정은 0이 아니라 null이고, 결과는 정해진 말만 받는다", () => {
    expect(operatorValueOrderAssignmentSchema.safeParse(assignment).success).toBe(true);
    expect(operatorValueOrderAssignmentSchema.safeParse({
      ...assignment, expectedWinRatio: null, firstExpectedWinRatio: null, changePercent: null, expectedRoundCount: null,
    }).success).toBe(true);
    expect(operatorValueOrderAssignmentSchema.safeParse({ ...assignment, result: "would-have-won" }).success).toBe(false);
  });

  test("낙찰한 사업장 번호는 우리 사업장이 낙찰받은 공고에만 있다", () => {
    const notice = {
      customer: { workspaceId: "5", name: { kind: "operator", text: "고객 가" } },
      auctionAttemptId: "900",
      organizationLabel: "가온중학교",
      itemLabel: "육류",
      areas: [],
      baseAmount: { amount: "5000000.00", currency: "KRW" },
      firstAssignedAt: "2026-12-05T01:02:03Z",
      openedAt: null,
      largestChangePercent: null,
      floor: null,
      assignments: [assignment],
    };
    expect(operatorValueOrderNoticeSchema.safeParse({ ...notice, result: { state: "won", registeredBusinessId: "31" } }).success).toBe(true);
    expect(operatorValueOrderNoticeSchema.safeParse({ ...notice, result: { state: "won" } }).success).toBe(false);
    expect(operatorValueOrderNoticeSchema.safeParse({ ...notice, result: { state: "other-won", registeredBusinessId: "31" } }).success).toBe(false);
  });
});
