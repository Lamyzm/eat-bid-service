import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorFirmCallV1Operations } from "./firm-call.operations";
import {
  maxOperatorCallListFirms,
  operatorCallListOrderCommandSchema,
  operatorCallStartOutcomeSchema,
  operatorCallerSchema,
  operatorFirmLastContactSchema,
  recordOperatorCallResultCommandSchema,
} from "./firm-call.resource";
import { setOperatorFirmPhoneCommandSchema } from "./firm-sales.resource";

const at = "2027-01-02T01:00:00Z";
const details = { difficulties: ["few-awards"], memo: "예시 메모" } as const;
const firm = {
  supplierPartyId: "42",
  supplierLabel: "예시푸드",
  listed: null,
  declined: false,
  phone: null,
  nextContactOn: null,
  lastContact: null,
  holder: null,
  openCall: null,
  seatCustomers: [],
  seatRecordFirms: [],
} as const;
const shared = { asOf: at, today: "2027-01-02", me: "11", callers: [{ principalId: "11", name: null }], period: null, areas: [] } as const;

describe("운영자 업체 통화 공개 계약", () => {
  test("거절한 업체에는 다시 연락할 날을 함께 보낼 수 없고, 나머지 결과는 날을 잡거나 비운 것을 반드시 적는다", () => {
    const parse = (body: unknown) => recordOperatorCallResultCommandSchema.safeParse(body).success;
    expect(parse({ ...details, result: "refused" })).toBe(true);
    expect(parse({ ...details, result: "refused", nextContactOn: null })).toBe(false);
    for (const result of ["record-sent", "later", "not-interested", "no-answer", "wrong-number"]) {
      expect(parse({ ...details, result, nextContactOn: null })).toBe(true);
      expect(parse({ ...details, result, nextContactOn: "2027-01-05" })).toBe(true);
      // 잡혀 있던 날을 모르고 넘기지 않게 한다.
      expect(parse({ ...details, result })).toBe(false);
    }
    expect(parse({ ...details, result: "later", nextContactOn: "내일" })).toBe(false);
    expect(parse({ ...details, result: "sold", nextContactOn: null })).toBe(false);
    expect(parse({ difficulties: [], memo: " ", result: "later", nextContactOn: null })).toBe(false);
    expect(parse({ difficulties: [], memo: null, result: "later", nextContactOn: null })).toBe(true);
  });

  test("번호를 찾은 곳은 고른 것이고, 고를 것이 없을 때만 글로 적는다", () => {
    const parse = (source: unknown) => setOperatorFirmPhoneCommandSchema.safeParse({ phoneNumber: "055-900-0000", source }).success;
    expect(parse({ kind: "web-search" })).toBe(true);
    expect(parse({ kind: "kakao-map" })).toBe(true);
    expect(parse({ kind: "other", text: "예시 협회 명부" })).toBe(true);
    expect(parse({ kind: "other" })).toBe(false);
    expect(parse({ kind: "web-search", text: "예시" })).toBe(false);
    // 찾은 곳 칸이 없는 지금 화면도 계속 번호를 적을 수 있다.
    expect(setOperatorFirmPhoneCommandSchema.safeParse({ phoneNumber: "055-900-0000" }).success).toBe(true);
  });

  test("시작하지 못한 까닭마다 화면이 다음에 할 일을 정할 값이 실린다", () => {
    for (const outcome of [
      { kind: "started", callId: "5" },
      { kind: "seat-taken", customers: [{ workspaceId: "7", name: { kind: "unnamed" } }] },
      { kind: "declined" },
      { kind: "on-call", principalId: "12" },
      { kind: "held-by-other", principalId: "12", throughOn: "2027-01-05" },
      { kind: "no-phone" },
      { kind: "full" },
    ]) {
      expect(operatorCallStartOutcomeSchema.safeParse(outcome).success).toBe(true);
    }
    expect(operatorCallStartOutcomeSchema.safeParse({ kind: "seat-taken", customers: [] }).success).toBe(false);
    expect(operatorCallStartOutcomeSchema.safeParse({ kind: "on-call" }).success).toBe(false);
  });

  test("마지막 연락은 통화 결과와 기록 가운데 하나이고, 이름 없는 운영자는 빈 글이 아니라 null이다", () => {
    const common = { at, principalId: "11" };
    expect(operatorFirmLastContactSchema.safeParse({ kind: "call", result: "no-answer", ...common }).success).toBe(true);
    expect(operatorFirmLastContactSchema.safeParse({ kind: "note", channel: "message", ...common }).success).toBe(true);
    // 메모만 적은 기록은 연락이 아니다.
    expect(operatorFirmLastContactSchema.safeParse({ kind: "note", channel: "memo", ...common }).success).toBe(false);
    expect(operatorCallerSchema.safeParse({ principalId: "11", name: "" }).success).toBe(false);
  });

  test("차례는 담을 수 있는 수까지만 받는다", () => {
    const ids = (count: number) => ({ supplierPartyIds: Array.from({ length: count }, (_, index) => String(index + 1)) });
    expect(operatorCallListOrderCommandSchema.safeParse(ids(maxOperatorCallListFirms)).success).toBe(true);
    expect(operatorCallListOrderCommandSchema.safeParse(ids(maxOperatorCallListFirms + 1)).success).toBe(false);
    expect(operatorCallListOrderCommandSchema.safeParse(ids(0)).success).toBe(false);
  });

  test("빈 목록과, 합계가 없는 업체의 통화 재료를 싣는다", () => {
    const list = operatorFirmCallV1Operations.getOperatorCallList.successResponses[200].schema;
    const empty = { ...shared, firms: [], contactedFirms: [] };
    expect<unknown>(list.parse(empty)).toEqual(empty);
    // 연락한 날은 물은 요청에만 싣는다. 이 key가 없어도 옛 응답으로 읽는다.
    const contacted = { supplierPartyId: "42", contacted: true, nextContactOn: null };
    expect(list.safeParse({ ...empty, contactedFirms: [contacted, { ...contacted, supplierPartyId: "43", lastContactedOn: "2027-01-07" }] }).success).toBe(true);
    const { querySchema } = operatorFirmCallV1Operations.getOperatorCallList;
    expect(querySchema.parse({ include: "last-contacted-on" })).toEqual({ include: "last-contacted-on" });
    expect(querySchema.safeParse({ include: "all" }).success).toBe(false);
    const sheet = operatorFirmCallV1Operations.getOperatorCallSheet.successResponses[200].schema;
    const bare = { ...shared, firm, place: null, calls: [], closestNextRank: null };
    expect<unknown>(sheet.parse(bare)).toEqual(bare);
    // 사업자번호는 이 화면에 싣지 않는다.
    expect(sheet.safeParse({ ...bare, firm: { ...firm, businessNumber: "900-00-10023" } }).success).toBe(false);
  });

  test("operation이 운영자 경로에 서고 공개 registry와 응답 시간 표에 실린다", () => {
    const { addOperatorCallListFirm, getOperatorCallSheet, holdOperatorFirm, leaveOperatorCall, recordOperatorCallResult, setOperatorCallListOrder, startOperatorCall } = operatorFirmCallV1Operations;
    const firmPath = { path: { supplierPartyId: "42" } } as const;
    const callPath = { path: { callId: "5" } } as const;
    expect([
      addOperatorCallListFirm.buildPath(firmPath),
      setOperatorCallListOrder.buildPath({}),
      holdOperatorFirm.buildPath(firmPath),
      getOperatorCallSheet.buildPath(firmPath),
      startOperatorCall.buildPath(firmPath),
      leaveOperatorCall.buildPath(callPath),
      recordOperatorCallResult.buildPath(callPath),
    ]).toEqual([
      "/api/v1/operator/call-list/firms/42",
      "/api/v1/operator/call-list/order",
      "/api/v1/operator/firms/42/holder",
      "/api/v1/operator/firms/42/call-sheet",
      "/api/v1/operator/firms/42/calls",
      "/api/v1/operator/calls/5/leave",
      "/api/v1/operator/calls/5/result",
    ]);
    for (const operation of Object.values(operatorFirmCallV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
      expect(operationBudgets[operation.operationId]?.tier).toBe(operation.method === "get" ? "operator" : "write");
    }
  });
});
