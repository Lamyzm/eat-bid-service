import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorAccountPassV1Operations } from "./account-pass.operations";
import {
  accountPassCommandResultSchema,
  accountPassSeatCommandResultSchema,
  bulkExtendAccountPassCommandSchema,
  extendAccountPassCommandSchema,
  grantAccountPassCommandSchema,
  removeAccountPassSeatCommandSchema,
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

  test("발급은 자리를 고를 수 있고 빈 목록도 받지만, 연장은 자리를 고르지 않는다", () => {
    const meat = { regionCodeValueId: "15659", item: { kind: "atom", atom: "육류" } };
    const grant = { length: { kind: "months", months: 3 }, reason: "payment", seats: [meat, { regionCodeValueId: "15659", item: { kind: "no-main-item-restriction" } }] };
    expect(grantAccountPassCommandSchema.parse(grant)).toEqual(grant);
    expect(grantAccountPassCommandSchema.parse({ ...grant, seats: [] }).seats).toEqual([]);
    // 품목 칸은 의미로만 받는다. code value id를 보내면 거절한다.
    expect(grantAccountPassCommandSchema.safeParse({ ...grant, seats: [{ regionCodeValueId: "15659", itemCodeValueId: "9" }] }).success).toBe(false);
    expect(extendAccountPassCommandSchema.safeParse(grant).success).toBe(false);
  });

  test("찬 자리 거절은 걸린 자리와 주인을 싣고, 자리 빼기는 고정 사유만 받는다", () => {
    const conflict = {
      seat: { regionCodeValueId: "15659", item: { kind: "atom", atom: "육류" } },
      regionLabel: "경상남도 양산시",
      holder: { workspaceId: "7", name: "동원축산" },
      holderEndsAt: "2027-03-08T15:00:00Z",
    };
    expect(accountPassCommandResultSchema.parse({ kind: "rejected", rejection: { reason: "seat-taken", conflicts: [conflict] } }).kind).toBe("rejected");
    expect(accountPassCommandResultSchema.safeParse({ kind: "rejected", rejection: { reason: "seat-taken", conflicts: [] } }).success).toBe(false);
    expect(accountPassSeatCommandResultSchema.parse({ kind: "rejected", rejection: { reason: "seat-already-held" } }).kind).toBe("rejected");
    expect(removeAccountPassSeatCommandSchema.parse({ reason: "customer-request" })).toEqual({ reason: "customer-request" });
    expect(removeAccountPassSeatCommandSchema.safeParse({ reason: "refund" }).success).toBe(false);
  });

  test("아홉 operation은 server가 소유하는 operator resource 경로에서 파생한다", () => {
    expect(operatorAccountPassV1Operations.getOperatorAccountPassSeats.buildPath({ path: { workspaceId: "4" } }))
      .toBe("/api/v1/operator/account-passes/4/seats");
    expect(operatorAccountPassV1Operations.removeAccountPassSeat.buildPath({ path: { workspaceId: "4", marketSeatId: "12" } }))
      .toBe("/api/v1/operator/account-passes/4/seats/12/removal");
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
