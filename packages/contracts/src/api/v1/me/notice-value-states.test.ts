import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myNoticeValueStatesQuerySchema, myNoticeValueStatesV1Operations } from "./notice-value-states.operations";
import { myNoticeValueStatesV1ResponseSchema, NOTICE_VALUE_STATES } from "./notice-value-states.response";
import { maxNoticeValueIds, NOTICE_VALUE_ABSENT_REASONS } from "./notice-values.response";

const operation = myNoticeValueStatesV1Operations.listMyNoticeValueStates;
const body = {
  rows: [{ auctionId: "8001", state: "value" }, { auctionId: "8002", state: "floor-rate-excluded" }],
  meta: {
    asOf: "2026-12-31T00:42:00Z",
    calculationVersion: "notice-values-2",
    openAuctionSnapshotBuild: {
      buildId: "601",
      sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f",
      calcVersion: "mart-r2",
      computedAt: "2026-12-31T00:10:00Z",
      coverage: "partial",
      regionScheme: "eat:auction-location-sigungu",
    },
  },
};

describe("공고마다 값이 있는지 operation 계약(#1546)", () => {
  test("공개 registry가 한 번만 갖고 보이는 쪽 값과 같은 등급이며 path는 계약이 만든다", () => {
    expect(publicHttpOperationRegistry.filter((entry) => entry.operationId === "listMyNoticeValueStates")).toHaveLength(1);
    expect(operationBudgets.listMyNoticeValueStates?.tier).toBe(operationBudgets.getMyNoticeValues?.tier);
    expect(operation.buildPath({ path: undefined, query: { ids: ["8001", "8002"], businessId: ["3"] } }))
      .toBe("/api/v1/me/notice-value-states?businessId=3&ids=8001&ids=8002");
  });

  test("공고 id는 1~100건이고 덧붙일 칸을 묻지 못한다", () => {
    expect(myNoticeValueStatesQuerySchema.parse({ ids: "8001" })).toMatchObject({ ids: ["8001"] });
    expect(myNoticeValueStatesQuerySchema.safeParse({}).success).toBe(false);
    const tooMany = Array.from({ length: maxNoticeValueIds + 1 }, (_, index) => String(index + 1));
    expect(myNoticeValueStatesQuerySchema.safeParse({ ids: tooMany }).success).toBe(false);
    expect(myNoticeValueStatesQuerySchema.safeParse({ ids: "8001", include: "value-models" }).success).toBe(false);
  });

  test("상태는 값이 있음과 보이는 쪽 값의 까닭뿐이고 금액을 실을 자리가 없다", () => {
    expect(NOTICE_VALUE_STATES).toEqual(["value", ...NOTICE_VALUE_ABSENT_REASONS]);
    expect(myNoticeValueStatesV1ResponseSchema.parse(body)).toEqual(body);
    const withAmount = { ...body, rows: [{ ...body.rows[0]!, amount: { amount: "1000.00", currency: "KRW" } }] };
    expect(myNoticeValueStatesV1ResponseSchema.safeParse(withAmount).success).toBe(false);
  });
});
