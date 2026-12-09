import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorAccountPassV1Operations } from "./account-pass.operations";
import {
  accountPassCommandResultSchema,
  bulkExtendAccountPassCommandSchema,
  grantAccountPassCommandSchema,
  terminateAccountPassCommandSchema,
} from "./account-pass.resource";

describe("운영자 계정 이용권 공개 계약", () => {
  test("발급 사유는 기본값 없이 늘 받고, 해지 사유 묶음과 섞이지 않는다", () => {
    const grant = { length: { kind: "months", months: 3 }, reason: "payment", payerName: "김오뚜기" };
    expect(grantAccountPassCommandSchema.parse(grant)).toEqual(grant);
    expect(grantAccountPassCommandSchema.safeParse({ length: grant.length }).success).toBe(false);
    expect(grantAccountPassCommandSchema.safeParse({ ...grant, reason: "refund" }).success).toBe(false);
    expect(grantAccountPassCommandSchema.safeParse({ ...grant, length: { kind: "months", months: 13 } }).success).toBe(false);
    expect(grantAccountPassCommandSchema.safeParse({ ...grant, actorPrincipalId: "1" }).success).toBe(false);

    const terminate = { confirmWorkspaceId: "4", point: { kind: "on", expiresOn: "2027-01-14" }, reason: "refund" };
    expect(terminateAccountPassCommandSchema.parse(terminate)).toEqual(terminate);
    expect(terminateAccountPassCommandSchema.safeParse({ ...terminate, reason: "payment" }).success).toBe(false);
    expect(terminateAccountPassCommandSchema.safeParse({ ...terminate, confirmWorkspaceId: undefined }).success).toBe(false);
  });

  test("일괄 연장은 요청 id(uuid)와 계정 목록을 받는다", () => {
    const bulk = { requestId: "8f9d6a52-1d2e-4a43-9a7e-6c3f7a0d0b11", workspaceIds: ["1", "4"], months: 1, reason: "payment" };
    expect(bulkExtendAccountPassCommandSchema.parse(bulk)).toEqual(bulk);
    expect(bulkExtendAccountPassCommandSchema.safeParse({ ...bulk, requestId: "again" }).success).toBe(false);
    expect(bulkExtendAccountPassCommandSchema.safeParse({ ...bulk, workspaceIds: [] }).success).toBe(false);
  });

  test("거절은 200 결과로 이유를 싣는다", () => {
    expect(accountPassCommandResultSchema.parse({
      kind: "rejected",
      rejection: { reason: "pass-active", endsAt: "2027-01-08T15:00:00Z" },
    }).kind).toBe("rejected");
    expect(accountPassCommandResultSchema.safeParse({ kind: "rejected", rejection: { reason: "pass-active" } }).success).toBe(false);
  });

  test("여섯 operation은 server가 소유하는 operator resource 경로에서 파생한다", () => {
    expect(operatorAccountPassV1Operations.getOperatorAccountPass.buildPath({ path: { workspaceId: "4" } }))
      .toBe("/api/v1/operator/account-passes/4");
    expect(operatorAccountPassV1Operations.cancelAccountPass.buildPath({ path: { workspaceId: "4" } }))
      .toBe("/api/v1/operator/account-passes/4/cancellation");
    expect(operatorAccountPassV1Operations.bulkExtendAccountPasses.buildPath({})).toBe("/api/v1/operator/account-pass-extensions");
    for (const operation of Object.values(operatorAccountPassV1Operations)) {
      const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId);
      expect(found).toHaveLength(1);
      expect(found[0]?.implementationOwner).toBe("server");
    }
  });
});
