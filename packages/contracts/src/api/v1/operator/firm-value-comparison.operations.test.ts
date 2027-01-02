import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorFirmValueComparisonV1Operations } from "./firm-value-comparison.operations";

const { getOperatorFirmValueComparisons, getOperatorFirmValueComparison } = operatorFirmValueComparisonV1Operations;
const publication = { fromMonth: "2026-01", throughMonth: "2026-12", computedAt: "2027-01-01T00:00:00Z" };
const counts = { comparedBidCount: 40, actualAwardCount: 2, replayAwardCount: 3, expectedAwardCount: "2.5" };

describe("업체 값 비교 operation 계약", () => {
  test("발행이 없으면 목록은 null과 빈 배열이고 업체 하나는 까닭을 가른다", () => {
    const list = getOperatorFirmValueComparisons.successResponses[200].schema;
    expect(list.parse({ publication: null, firms: [] })).toEqual({ publication: null, firms: [] });

    const one = getOperatorFirmValueComparison.successResponses[200].schema;
    expect(one.safeParse({ status: "not-published" }).success).toBe(true);
    expect(one.safeParse({ status: "no-comparable-notice", publication }).success).toBe(true);
    expect(one.safeParse({ status: "no-comparable-notice" }).success).toBe(false);
    expect(one.safeParse({
      status: "compared",
      publication,
      total: { supplierPartyId: "42", ...counts },
      months: [{ month: "2026-11", ...counts }],
    }).success).toBe(true);
  });

  test("기대 낙찰 수는 소수 한 자리 글이고 숫자로는 받지 않는다", () => {
    const list = getOperatorFirmValueComparisons.successResponses[200].schema;
    const firm = { supplierPartyId: "42", ...counts };
    expect(list.safeParse({ publication, firms: [firm] }).success).toBe(true);
    expect(list.safeParse({ publication, firms: [{ ...firm, expectedAwardCount: 2.5 }] }).success).toBe(false);
    expect(list.safeParse({ publication, firms: [{ ...firm, expectedAwardCount: "2.50" }] }).success).toBe(false);
  });

  test("두 operation이 운영자 경로에 서고 공개 registry와 응답 시간 표에 실린다", () => {
    expect(getOperatorFirmValueComparisons.buildPath({})).toBe("/api/v1/operator/firm-value-comparisons");
    expect(getOperatorFirmValueComparison.buildPath({ path: { supplierPartyId: "42" } }))
      .toBe("/api/v1/operator/firms/42/value-comparison");
    for (const operation of Object.values(operatorFirmValueComparisonV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
      expect(operationBudgets[operation.operationId]?.tier).toBe("operator");
    }
  });
});
