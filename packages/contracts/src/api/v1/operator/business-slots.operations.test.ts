import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { maxRegisteredBusinesses } from "../me/business.resource";
import { extendAccountPassCommandSchema, grantAccountPassCommandSchema } from "./account-pass.resource";
import { operatorBusinessSlotsV1Operations } from "./business-slots.operations";
import { setOperatorBusinessSlotsCommandSchema } from "./business-slots.resource";

const change = { slots: 5, previousSlots: null, changedAt: "2026-12-25T01:00:00Z", actorPrincipalId: "1" };

describe("운영자 사업장 칸 수 공개 계약", () => {
  test("칸 수는 1부터 등록 상한까지의 정수만 받고 행위자는 받지 않는다", () => {
    expect(setOperatorBusinessSlotsCommandSchema.parse({ slots: 1 })).toEqual({ slots: 1 });
    expect(setOperatorBusinessSlotsCommandSchema.parse({ slots: maxRegisteredBusinesses })).toEqual({ slots: maxRegisteredBusinesses });
    for (const slots of [0, maxRegisteredBusinesses + 1, 2.5, "5", null]) {
      expect(setOperatorBusinessSlotsCommandSchema.safeParse({ slots }).success).toBe(false);
    }
    expect(setOperatorBusinessSlotsCommandSchema.safeParse({ slots: 5, actorPrincipalId: "1" }).success).toBe(false);
  });

  test("정한 적이 없는 계정은 칸 수가 null이고 기록이 비어 있다", () => {
    const schema = operatorBusinessSlotsV1Operations.getOperatorBusinessSlots.successResponses[200].schema;
    const unset = { workspaceId: "4", slots: null, activeBusinessCount: 3, changes: [], asOf: "2026-12-25T01:00:00Z" };
    expect(schema.parse(unset)).toEqual(unset);
    // 칸을 넘은 계정도 그대로 싣는다.
    const over = { ...unset, slots: 5, activeBusinessCount: 6, changes: [{ ...change, slots: 5, previousSlots: 8 }, { ...change, slots: 8 }] };
    expect(schema.parse(over)).toEqual(over);
  });

  test("발급은 칸 수를 함께 받을 수 있고 옛 화면처럼 비워도 된다", () => {
    const grant = { length: { kind: "months", months: 3 }, reason: "payment" };
    expect(grantAccountPassCommandSchema.parse(grant)).toEqual(grant);
    expect(grantAccountPassCommandSchema.parse({ ...grant, businessSlots: 5 })).toEqual({ ...grant, businessSlots: 5 });
    expect(grantAccountPassCommandSchema.safeParse({ ...grant, businessSlots: 0 }).success).toBe(false);
  });

  test("연장은 칸 수를 받지 않는다", () => {
    const extend = { length: { kind: "months", months: 3 }, reason: "payment" };
    expect(extendAccountPassCommandSchema.parse(extend)).toEqual(extend);
    expect(extendAccountPassCommandSchema.safeParse({ ...extend, businessSlots: 5 }).success).toBe(false);
  });

  test("두 operation이 고객 한 명의 같은 경로를 쓰고 공개 registry에 실린다", () => {
    for (const operation of Object.values(operatorBusinessSlotsV1Operations)) {
      expect(operation.buildPath({ path: { workspaceId: "4" } })).toBe("/api/v1/operator/customers/4/business-slots");
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
    }
    expect(operationBudgets.getOperatorBusinessSlots?.tier).toBe("operator");
    expect(operationBudgets.setOperatorBusinessSlots?.tier).toBe("write");
  });
});
