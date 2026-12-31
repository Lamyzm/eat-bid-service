import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorAccountSeatV1Operations } from "./account-seat.operations";
import { addOperatorAccountSeatsCommandSchema } from "./account-seat.resource";

const gimhae = { codeValueId: "15653", scheme: "eat:eligibility-area", code: "15653", label: "경남/김해시" };
const at = "2027-01-02T01:00:00Z";

describe("운영자 계정 자리 공개 계약", () => {
  test("넣기 명령은 지역의 숫자 id와 품목 원자만 받는다", () => {
    const command = { areaCodeValueIds: ["15653"], items: ["육류", "가금류"] };
    expect(addOperatorAccountSeatsCommandSchema.parse(command)).toEqual({ areaCodeValueIds: ["15653"], items: ["육류", "가금류"] });
    for (const wrong of [
      { ...command, areaCodeValueIds: ["경남/김해시"] },
      { ...command, areaCodeValueIds: [] },
      { ...command, items: [] },
      // 품목 제한 없음은 공고의 상태이지 계정이 파는 품목이 아니다(ADR 0152 결정 5).
      { ...command, items: ["N"] },
      { ...command, actorPrincipalId: "1" },
    ]) {
      expect(addOperatorAccountSeatsCommandSchema.safeParse(wrong).success).toBe(false);
    }
  });

  test("계정 자리 응답은 같은 자리의 다른 계정과 바꾼 기록을 싣고, 자리가 없으면 빈 목록이다", () => {
    const schema = operatorAccountSeatV1Operations.getOperatorAccountSeats.successResponses[200].schema;
    const none = { workspaceId: "4", seats: [], changes: [], changesTruncated: false, asOf: at };
    expect(schema.parse(none)).toEqual(none);
    const shared = {
      ...none,
      seats: [{
        accountSeatId: "9", area: gimhae, item: "육류", addedAt: at, addedByPrincipalId: "1",
        otherAccounts: [{ accountSeatId: "10", workspaceId: "5", name: { kind: "operator", text: "홍길동" }, active: false, addedAt: at }],
      }],
      changes: [{ kind: "added", area: gimhae, item: "육류", changedAt: at, actorPrincipalId: "1" }],
    } as const;
    expect<unknown>(schema.parse(shared)).toEqual(shared);
  });

  test("고를 자리 목록은 지역이 없는 시도 묶음과 계정이 없는 자리를 싣지 않는다", () => {
    const schema = operatorAccountSeatV1Operations.listOperatorSeats.successResponses[200].schema;
    const empty = { areaGroups: [], occupied: [], auctionCounts: null, asOf: at };
    expect(schema.parse(empty)).toEqual(empty);
    expect(schema.safeParse({ ...empty, areaGroups: [{ sido: gimhae, areas: [] }] }).success).toBe(false);
    expect(schema.safeParse({ ...empty, occupied: [{ areaCodeValueId: "15653", item: "육류", accounts: [] }] }).success).toBe(false);
  });

  test("네 operation이 운영자 경로에 서고 공개 registry와 응답 시간 표에 실린다", () => {
    const { getOperatorAccountSeats, addOperatorAccountSeats, removeOperatorAccountSeat, listOperatorSeats } = operatorAccountSeatV1Operations;
    const path = { workspaceId: "4" };
    expect(getOperatorAccountSeats.buildPath({ path })).toBe("/api/v1/operator/customers/4/seats");
    expect(addOperatorAccountSeats.buildPath({ path })).toBe("/api/v1/operator/customers/4/seats");
    expect(removeOperatorAccountSeat.buildPath({ path: { ...path, accountSeatId: "9" } })).toBe("/api/v1/operator/customers/4/seats/9");
    expect(listOperatorSeats.buildPath({})).toBe("/api/v1/operator/seats");
    for (const operation of Object.values(operatorAccountSeatV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
      expect(operationBudgets[operation.operationId]?.tier).toBe(operation.method === "get" ? "operator" : "write");
    }
  });
});
