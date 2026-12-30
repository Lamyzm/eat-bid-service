import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { groupWorkspaceOf, type NumberRegistration } from "./number-group";

const START = Temporal.Instant.from("2026-10-01T00:00:00Z");
const [A, B, C, D] = [1n, 2n, 3n, 4n];

/** ADR 0148의 예다. 계정마다 등록한 번호를 적는다. 업체 이름은 지어낸 것이다. */
const REGISTERED = new Map([[A, ["가나푸드", "나래푸드"]], [B, ["나래푸드", "다온푸드"]], [C, ["다온푸드"]], [D, ["가나푸드"]]]);

/** `order` 순서로 계정이 등록했을 때 번호 하나의 등록 기록이다. */
function registrationsOf(firm: string, order: readonly bigint[]): NumberRegistration[] {
  return order.flatMap((workspaceId, turn) => REGISTERED.get(workspaceId)!.includes(firm)
    ? [registration(workspaceId, turn)]
    : []);
}

function registration(workspaceId: bigint, turn: number, overrides: Partial<NumberRegistration> = {}): NumberRegistration {
  return {
    registeredBusinessId: BigInt(100 + turn), workspaceId, registeredAt: START.add({ hours: turn }), active: true, accountHasPass: true, ...overrides,
  };
}

const groupsOf = (order: readonly bigint[], decided: Readonly<Record<string, bigint>> = {}) =>
  ["가나푸드", "나래푸드", "다온푸드"].map((firm) =>
    groupWorkspaceOf({ decidedWorkspaceId: decided[firm] ?? null, registrations: registrationsOf(firm, order) }));

describe("사업자번호의 묶음", () => {
  test("계정 넷이 번호를 겹쳐 등록하면 번호마다 가장 먼저 등록한 계정의 묶음이다", () => {
    expect(groupsOf([A, B, C, D])).toEqual([A, A, B]);
  });

  test("등록 순서가 달라지면 묶음도 그 순서를 따른다", () => {
    expect(groupsOf([D, A, B, C])).toEqual([D, A, B]);
    expect(groupsOf([C, B, A, D])).toEqual([A, B, C]);
  });

  test("관계없는 계정이 같은 번호를 나중에 등록해도 앞서 정해진 묶음은 바뀌지 않는다", () => {
    const alone = groupsOf([A]).slice(0, 2);
    expect(groupsOf([A, B]).slice(0, 2)).toEqual(alone);
    expect(groupsOf([A, B, C, D]).slice(0, 2)).toEqual(alone);
  });

  test("운영자가 옮긴 번호만 옮긴 계정의 묶음이 되고 나머지는 그대로다", () => {
    expect(groupsOf([A, B, C, D], { 다온푸드: A })).toEqual([A, A, A]);
  });

  test("운영자는 그 번호를 등록하지 않은 계정의 묶음으로도 옮길 수 있다", () => {
    expect(groupWorkspaceOf({ decidedWorkspaceId: C, registrations: [registration(A, 0)] })).toBe(C);
    expect(groupWorkspaceOf({ decidedWorkspaceId: C, registrations: [] })).toBe(C);
  });

  test("이용권이 없는 계정은 먼저 등록했어도 기본 묶음이 되지 않는다", () => {
    const expired = registration(A, 0, { accountHasPass: false });
    expect(groupWorkspaceOf({ decidedWorkspaceId: null, registrations: [expired, registration(B, 1)] })).toBe(B);
    expect(groupWorkspaceOf({ decidedWorkspaceId: null, registrations: [expired] })).toBeNull();
  });

  test("운영자가 정한 계정은 이용권이 끝나거나 등록을 빼도 그대로 묶음의 기준이다", () => {
    const gone = registration(A, 0, { accountHasPass: false, active: false });
    expect(groupWorkspaceOf({ decidedWorkspaceId: A, registrations: [gone, registration(B, 1)] })).toBe(A);
  });

  test("뺐다가 다시 등록한 계정은 처음 등록한 시각으로 견준다", () => {
    const first = registration(A, 0, { active: false });
    const again = registration(A, 5);
    expect(groupWorkspaceOf({ decidedWorkspaceId: null, registrations: [again, registration(B, 1), first] })).toBe(A);
  });

  test("등록을 뺀 계정은 다시 등록할 때까지 기본 묶음이 아니다", () => {
    const removed = registration(A, 0, { active: false });
    expect(groupWorkspaceOf({ decidedWorkspaceId: null, registrations: [removed, registration(B, 1)] })).toBe(B);
  });

  test("같은 시각에 등록했으면 먼저 적힌 등록이고, 읽은 순서에 따라 달라지지 않는다", () => {
    const one = registration(A, 1, { registeredAt: START });
    const other = registration(B, 0, { registeredAt: START });
    expect(groupWorkspaceOf({ decidedWorkspaceId: null, registrations: [one, other] })).toBe(B);
    expect(groupWorkspaceOf({ decidedWorkspaceId: null, registrations: [other, one] })).toBe(B);
  });
});
