import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorLearnedFirmDesignationV1Operations } from "./learned-firm-designation.operations";
import { designateLearnedFirmCommandSchema, learnedFirmDesignationResultSchema } from "./learned-firm-designation.resource";

describe("운영자 학습 업체 공개 계약", () => {
  test("학습 업체 정하기는 계정과 업체의 숫자 id만 받는다 — 행위자는 세션에서 온다", () => {
    expect(designateLearnedFirmCommandSchema.parse({ workspaceId: "1", supplierPartyId: "8001" }))
      .toEqual({ workspaceId: "1", supplierPartyId: "8001" });
    expect(designateLearnedFirmCommandSchema.safeParse({ workspaceId: "1", supplierPartyId: "예시푸드" }).success).toBe(false);
    expect(designateLearnedFirmCommandSchema.safeParse({ workspaceId: "1", supplierPartyId: "8001", actorPrincipalId: "1" }).success)
      .toBe(false);
  });

  test("학습 업체 거절은 200 결과로 이유를 싣는다", () => {
    expect(learnedFirmDesignationResultSchema.parse({ kind: "rejected", rejection: { reason: "firm-held-elsewhere" } }).kind)
      .toBe("rejected");
    expect(learnedFirmDesignationResultSchema.safeParse({ kind: "rejected", rejection: { reason: "workspace-has-enabled-firm" } }).success)
      .toBe(false);
  });

  test("학습 업체 정하기는 server가 소유하고, 번호 묶기 operation은 없다", () => {
    expect(operatorLearnedFirmDesignationV1Operations.designateLearnedFirm.buildPath({})).toBe("/api/v1/operator/learned-firm-designations");
    const owners = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === "designateLearnedFirm");
    expect(owners.map((operation) => operation.implementationOwner)).toEqual(["server"]);
    expect(publicHttpOperationRegistry.filter((candidate) => /number-(re)?link/u.test(candidate.pathTemplate))).toEqual([]);
  });
});
