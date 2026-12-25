import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorAreaCapacityV1Operations } from "./area-capacity.operations";
import { maxAreaCapacity, setOperatorAreaCapacityCommandSchema } from "./area-capacity.resource";

const gimhae = { codeValueId: "15653", scheme: "eat:eligibility-area", code: "15653", label: "경남/김해시" };

describe("운영자 지역별 받을 사업장 수 공개 계약", () => {
  test("받을 수는 1부터 상한까지의 정수만 받고 지역 이름과 행위자는 받지 않는다", () => {
    expect(setOperatorAreaCapacityCommandSchema.parse({ capacity: 7 })).toEqual({ capacity: 7 });
    for (const capacity of [0, maxAreaCapacity + 1, 1.5, "7"]) {
      expect(setOperatorAreaCapacityCommandSchema.safeParse({ capacity }).success).toBe(false);
    }
    expect(setOperatorAreaCapacityCommandSchema.safeParse({ capacity: 7, label: "경남/김해시" }).success).toBe(false);
  });

  test("응답은 정한 지역만 싣고 기본값을 따로 싣는다", () => {
    const schema = operatorAreaCapacityV1Operations.listOperatorAreaCapacities.successResponses[200].schema;
    const empty = { defaultCapacity: 5, items: [], changes: [], asOf: "2026-12-25T01:00:00Z" };
    expect(schema.parse(empty)).toEqual(empty);
    const change = { eligibilityArea: gimhae, capacity: 7, previousCapacity: null, changedAt: "2026-12-25T01:00:00Z", actorPrincipalId: "1" };
    const set = { ...empty, items: [{ eligibilityArea: gimhae, capacity: 7 }], changes: [change] };
    expect(schema.parse(set)).toEqual(set);
  });

  test("두 operation이 공개 registry에 실리고 지역은 숫자 코드로 가리킨다", () => {
    expect(operatorAreaCapacityV1Operations.listOperatorAreaCapacities.buildPath({})).toBe("/api/v1/operator/area-capacities");
    expect(operatorAreaCapacityV1Operations.setOperatorAreaCapacity.buildPath({ path: { codeValueId: "15653" } }))
      .toBe("/api/v1/operator/area-capacities/15653");
    for (const operation of Object.values(operatorAreaCapacityV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
    }
    expect(operationBudgets.listOperatorAreaCapacities?.tier).toBe("operator");
    expect(operationBudgets.setOperatorAreaCapacity?.tier).toBe("write");
  });
});
