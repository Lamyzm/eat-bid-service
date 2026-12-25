import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { operatorAreaCustomerV1Operations } from "./area-customer.operations";

const gimhae = { codeValueId: "15653", scheme: "eat:eligibility-area", code: "15653", label: "경남/김해시" };
const lineage = { buildId: "7", sourceReleaseId: null, calcVersion: "v1", computedAt: "2026-12-25T00:00:00Z", coverage: "complete", regionScheme: null };
const meta = {
  asOf: "2026-12-25T01:00:00Z",
  window: { fromMonth: "2026-01", throughMonth: "2026-12" },
  calculationVersion: "area-customers-v1",
  firmRoundBuild: lineage,
  eligibilityRoundBuild: lineage,
};
const business = {
  customer: { workspaceId: "4", name: { kind: "operator", text: "해들푸드" } },
  registeredBusinessId: "11",
  businessNumber: "9000000603",
  label: null,
  source: "most-bid",
  noticeCount: 48,
};

describe("운영자 지역별 고객 공개 계약", () => {
  test("지역 줄은 받을 수와 고객 사업장 수를 따로 싣고 남은 자리는 싣지 않는다", () => {
    const schema = operatorAreaCustomerV1Operations.listOperatorAreaCustomers.successResponses[200].schema;
    const area = { eligibilityArea: gimhae, capacity: 5, customerBusinessCount: 1, businesses: [{ ...business, areaNoticeCount: 40 }] };
    const response = { areas: [area], unknownAreaBusinesses: [{ ...business, source: "unknown", noticeCount: null }], meta };
    expect(schema.parse(response)).toEqual(response as ReturnType<typeof schema.parse>);
    expect(schema.safeParse({ ...response, areas: [{ ...area, remaining: 4 }] }).success).toBe(false);
  });

  test("고객 한 명의 사업장은 출처와 지역마다의 수를 싣고 고른 지역에는 넣은 공고 수가 없다", () => {
    const schema = operatorAreaCustomerV1Operations.getOperatorCustomerAreaCounts.successResponses[200].schema;
    const row = (source: string, noticeCount: number | null) => ({
      registeredBusinessId: "11",
      source,
      noticeCount: 0,
      areas: [{ eligibilityArea: gimhae, noticeCount, capacity: 5, customerBusinessCount: 3, countsThisBusiness: false }],
    });
    expect(schema.safeParse({ businesses: [row("most-bid", 40), row("operator", null)], meta }).success).toBe(true);
    // 넣을 공고의 지역 출처는 규칙이 달라 여기 오지 않는다.
    expect(schema.safeParse({ businesses: [row("past-bids", 1)], meta }).success).toBe(false);
  });

  test("두 operation이 공개 registry에 실리고 운영자 읽기 등급이다", () => {
    expect(operatorAreaCustomerV1Operations.listOperatorAreaCustomers.buildPath({})).toBe("/api/v1/operator/area-customers");
    expect(operatorAreaCustomerV1Operations.getOperatorCustomerAreaCounts.buildPath({ path: { workspaceId: "4" } }))
      .toBe("/api/v1/operator/customers/4/area-counts");
    for (const operation of Object.values(operatorAreaCustomerV1Operations)) {
      expect(publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operation.operationId)).toHaveLength(1);
      expect(operationBudgets[operation.operationId]?.tier).toBe("operator");
    }
  });
});
