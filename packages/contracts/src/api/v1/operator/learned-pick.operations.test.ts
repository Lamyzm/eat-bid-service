import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorLearnedPickV1Operations } from "./learned-pick.operations";
import { enableLearnedPickCommandSchema, learnedPickSwitchCommandResultSchema } from "./learned-pick.resource";

const switchRow = {
  workspace: { workspaceId: "4", name: "아버님 워크스페이스" },
  firm: { supplierPartyId: "1946", supplierLabel: "청솔푸드", businessNumber: "1234567890" },
  enabledAt: "2026-12-06T01:00:00Z",
  enabledByPrincipalId: "1",
  linked: true,
};

describe("운영자 학습 맞춤 스위치 공개 계약", () => {
  test("켜기 명령은 워크스페이스와 업체의 숫자 id만 받는다 — 행위자는 세션에서 온다", () => {
    expect(enableLearnedPickCommandSchema.parse({ workspaceId: "4", supplierPartyId: "1946" }))
      .toEqual({ workspaceId: "4", supplierPartyId: "1946" });
    expect(enableLearnedPickCommandSchema.safeParse({ workspaceId: "4", supplierPartyId: "청솔푸드" }).success).toBe(false);
    expect(enableLearnedPickCommandSchema.safeParse({ workspaceId: "4", supplierPartyId: "1946", actorPrincipalId: "1" }).success)
      .toBe(false);
  });

  test("목록은 켜진 줄마다 지금 등록 연결을 싣고 왕복한다", () => {
    const schema = operatorLearnedPickV1Operations.listLearnedPickSwitches.successResponses[200].schema;
    const response = { switches: [switchRow, { ...switchRow, linked: false }], asOf: "2026-12-06T01:00:00Z" };
    expect(schema.parse(response)).toEqual(response);
    expect(schema.safeParse({ ...response, switches: [{ ...switchRow, enabledByPrincipalId: null }] }).success).toBe(false);
  });

  test("거절은 200 결과로 이유를 싣고, 다른 업체가 켜져 있으면 그 업체를 함께 말한다", () => {
    expect(learnedPickSwitchCommandResultSchema.parse({
      kind: "rejected",
      rejection: { reason: "workspace-has-enabled-firm", enabledSupplierPartyId: "1946" },
    }).kind).toBe("rejected");
    expect(learnedPickSwitchCommandResultSchema.safeParse({
      kind: "rejected",
      rejection: { reason: "workspace-has-enabled-firm" },
    }).success).toBe(false);
    expect(learnedPickSwitchCommandResultSchema.safeParse({ kind: "enabled", switch: switchRow }).success).toBe(true);
    expect(learnedPickSwitchCommandResultSchema.safeParse({ kind: "disabled", disabledAt: "2026-12-06T02:00:00Z" }).success).toBe(true);
  });

  test("세 operation은 server가 소유하는 operator resource 경로에서 파생한다", () => {
    expect(operatorLearnedPickV1Operations.listLearnedPickSwitches.buildPath({})).toBe("/api/v1/operator/learned-pick-switches");
    expect(operatorLearnedPickV1Operations.enableLearnedPick.buildPath({})).toBe("/api/v1/operator/learned-pick-switches");
    expect(operatorLearnedPickV1Operations.disableLearnedPick.buildPath({ path: { workspaceId: "4" } }))
      .toBe("/api/v1/operator/learned-pick-switches/4/disabling");
    for (const operationId of ["listLearnedPickSwitches", "enableLearnedPick", "disableLearnedPick"]) {
      const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operationId);
      expect(found).toHaveLength(1);
      expect(found[0]?.implementationOwner).toBe("server");
    }
  });
});
