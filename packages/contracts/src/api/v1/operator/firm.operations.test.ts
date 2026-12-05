import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorFirmV1Operations } from "./firm.operations";
import { maxOperatorRecentFirms, operatorFirmSearchQuerySchema } from "./firm.resource";

const firm = { supplierPartyId: "1946", supplierLabel: "가나식품", businessNumber: "1234567890" };
const area = { codeValueId: "15653", code: "4825", scheme: "eat:eligibility-area", label: "김해시" };

describe("운영자 업체 둘러보기 공개 계약", () => {
  test("검색어는 두 글자부터 마흔 글자까지 받는다", () => {
    expect(operatorFirmSearchQuerySchema.parse({ q: "가나" })).toEqual({ q: "가나" });
    expect(operatorFirmSearchQuerySchema.safeParse({ q: "가" }).success).toBe(false);
    expect(operatorFirmSearchQuerySchema.safeParse({ q: "가".repeat(41) }).success).toBe(false);
    expect(operatorFirmSearchQuerySchema.safeParse({}).success).toBe(false);
  });

  test("후보는 최근 명단의 개찰 시각과 그 공고의 제한지역을 싣고, 명단이 없으면 둘 다 null이다", () => {
    const schema = operatorFirmV1Operations.searchOperatorFirms.successResponses[200].schema;
    const response = {
      firms: [
        { ...firm, lastOpenedAt: "2026-11-28T02:00:00Z", latestEligibilityAreas: [area] },
        { ...firm, supplierPartyId: "1947", lastOpenedAt: null, latestEligibilityAreas: null },
      ],
    };
    expect(schema.parse(response)).toEqual(response);
    expect(schema.safeParse({ ...response, roundsWindow: { fromMonth: "2026-09", throughMonth: "2026-11" } }).success).toBe(false);
  });

  test("관측 사업자번호는 체크디짓을 보지 않고 열 자리 숫자만 받는다", () => {
    const schema = operatorFirmV1Operations.listOperatorRecentFirms.successResponses[200].schema;
    const recent = { ...firm, businessNumber: "1111111111", viewedAt: "2026-12-05T12:00:00Z" };
    expect(schema.safeParse({ firms: [recent] }).success).toBe(true);
    expect(schema.safeParse({ firms: [{ ...recent, businessNumber: "111-11-11111" }] }).success).toBe(false);
    expect(schema.safeParse({ firms: [{ ...recent, businessNumber: null, supplierLabel: null }] }).success).toBe(true);
  });

  test("최근 본 업체는 열 개까지만 싣는다", () => {
    const schema = operatorFirmV1Operations.listOperatorRecentFirms.successResponses[200].schema;
    const recent = { ...firm, viewedAt: "2026-12-05T12:00:00Z" };
    expect(schema.safeParse({ firms: Array.from({ length: maxOperatorRecentFirms }, () => recent) }).success).toBe(true);
    expect(schema.safeParse({ firms: Array.from({ length: maxOperatorRecentFirms + 1 }, () => recent) }).success).toBe(false);
  });

  test("세 operation은 server가 소유하는 operator resource 경로에서 파생한다", () => {
    expect(operatorFirmV1Operations.searchOperatorFirms.buildPath({ path: undefined, query: { q: "가나 식품" } }))
      .toBe("/api/v1/operator/firms?q=%EA%B0%80%EB%82%98+%EC%8B%9D%ED%92%88");
    expect(operatorFirmV1Operations.listOperatorRecentFirms.buildPath({ path: undefined })).toBe("/api/v1/operator/recent-firms");
    expect(operatorFirmV1Operations.recordOperatorRecentFirm.buildPath({ path: { supplierPartyId: "1946" } }))
      .toBe("/api/v1/operator/recent-firms/1946");
    for (const operationId of ["searchOperatorFirms", "listOperatorRecentFirms", "recordOperatorRecentFirm"]) {
      const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operationId);
      expect(found).toHaveLength(1);
      expect(found[0]?.implementationOwner).toBe("server");
      expect(found[0]?.problemResponses[403]).toBeDefined();
    }
  });
});
