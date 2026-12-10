import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorValueCheckV1Operations } from "./value-check.operations";
import { addValueCheckTargetCommandSchema, valueCheckCommandResultSchema } from "./value-check.resource";

const target = {
  valueCheckTargetId: "7",
  firm: { supplierPartyId: "1946", supplierLabel: "청솔푸드", businessNumber: "1234567890" },
  reason: "양산 영업 상담",
  addedAt: "2026-12-10T01:00:00Z",
  addedByPrincipalId: "1",
  status: { kind: "pending" },
};

describe("운영자 확인 대상 공개 계약", () => {
  test("넣기 명령은 검증번호가 맞는 사업자번호와 까닭만 받는다 — 행위자는 세션에서 온다", () => {
    expect(addValueCheckTargetCommandSchema.parse({ businessNumber: "2482400480", reason: "상담" }))
      .toEqual({ businessNumber: "2482400480", reason: "상담" });
    expect(addValueCheckTargetCommandSchema.safeParse({ businessNumber: "2482400481", reason: "상담" }).success).toBe(false);
    expect(addValueCheckTargetCommandSchema.safeParse({ businessNumber: "2482400480", reason: "" }).success).toBe(false);
    expect(addValueCheckTargetCommandSchema.safeParse({ businessNumber: "2482400480", reason: "상담", supplierPartyId: "1" })
      .success).toBe(false);
  });

  test("목록은 줄마다 계산 상태를 싣고, 끝난 줄은 시작·끝 시각을, 실패한 줄은 실패 분류를 든다", () => {
    const schema = operatorValueCheckV1Operations.listValueCheckTargets.successResponses[200].schema;
    const response = {
      targets: [
        target,
        { ...target, valueCheckTargetId: "8", status: { kind: "computing", startedAt: "2026-12-10T01:05:00Z" } },
        {
          ...target,
          valueCheckTargetId: "9",
          status: { kind: "done", startedAt: "2026-12-10T01:05:00Z", finishedAt: "2026-12-10T01:11:00Z" },
        },
        { ...target, valueCheckTargetId: "10", status: { kind: "failed", startedAt: "2026-12-10T01:05:00Z", failureCategory: "CONFIGURATION" } },
      ],
      asOf: "2026-12-10T01:12:00Z",
    };
    expect(schema.parse(response)).toEqual(response);
    expect(schema.safeParse({ ...response, targets: [{ ...target, status: { kind: "done" } }] }).success).toBe(false);
  });

  test("거절은 200 결과로 이유를 싣고, 이미 확인 중이면 그 줄 번호를 함께 말한다", () => {
    expect(valueCheckCommandResultSchema.parse({
      kind: "rejected",
      rejection: { reason: "already-checking", valueCheckTargetId: "7" },
    }).kind).toBe("rejected");
    expect(valueCheckCommandResultSchema.safeParse({ kind: "rejected", rejection: { reason: "already-checking" } }).success)
      .toBe(false);
    expect(valueCheckCommandResultSchema.safeParse({ kind: "added", target }).success).toBe(true);
    expect(valueCheckCommandResultSchema.safeParse({ kind: "removed", removedAt: "2026-12-10T02:00:00Z" }).success).toBe(true);
  });

  test("세 operation은 server가 소유하는 operator resource 경로에서 파생한다", () => {
    expect(operatorValueCheckV1Operations.listValueCheckTargets.buildPath({})).toBe("/api/v1/operator/value-check-targets");
    expect(operatorValueCheckV1Operations.addValueCheckTarget.buildPath({})).toBe("/api/v1/operator/value-check-targets");
    expect(operatorValueCheckV1Operations.removeValueCheckTarget.buildPath({ path: { valueCheckTargetId: "7" } }))
      .toBe("/api/v1/operator/value-check-targets/7/removal");
    for (const operationId of ["listValueCheckTargets", "addValueCheckTarget", "removeValueCheckTarget"]) {
      const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operationId);
      expect(found).toHaveLength(1);
      expect(found[0]?.implementationOwner).toBe("server");
    }
  });
});
