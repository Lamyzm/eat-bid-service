import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorCustomerV1Operations } from "./customer.operations";
import { operatorTrialAccountV1Operations } from "./trial-account.operations";

const { getOperatorTrialAccount: read, addOperatorTrialBusiness: add } = operatorTrialAccountV1Operations;

describe("운영자 체험 계정 공개 계약", () => {
  test("아직 만들지 않은 체험 계정은 번호가 null이다", () => {
    const schema = read.successResponses[200].schema;
    expect(schema.parse({ workspaceId: null })).toEqual({ workspaceId: null });
    expect(schema.parse({ workspaceId: "12" })).toEqual({ workspaceId: "12" });
    expect(schema.safeParse({}).success).toBe(false);
  });

  test("번호는 줄표가 있어도 열 자리로 받고, 계정이나 행위자는 본문으로 받지 않는다", () => {
    expect(add.bodySchema.parse({ businessNumber: "900-00-10023" })).toEqual({ businessNumber: "9000010023" });
    for (const body of [{}, { businessNumber: "900-00-1002" }, { businessNumber: "900-00-10023", workspaceId: "4" }, { businessNumber: "900-00-10023", actorPrincipalId: "1" }]) {
      expect(add.bodySchema.safeParse(body).success).toBe(false);
    }
  });

  test("넣는 길은 빼는 길과 같은 사업장 경로를 쓰고, 둘 다 공개 registry와 예산에 실린다", () => {
    const businesses = add.buildPath({ path: { workspaceId: "4" } });
    expect(operatorCustomerV1Operations.revokeOperatorCustomerBusiness.buildPath({ path: { workspaceId: "4", businessId: "7" } })).toBe(`${businesses}/7`);
    for (const operation of [read, add]) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
    }
    expect(operationBudgets.getOperatorTrialAccount?.tier).toBe("operator");
    expect(operationBudgets.addOperatorTrialBusiness?.tier).toBe("write");
  });
});
