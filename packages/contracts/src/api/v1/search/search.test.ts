import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { searchV1Operations } from "./operations";
import { headSearchQuerySchema, headSearchV1ResponseSchema } from "./search.response";

const area = { codeValueId: "7651", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };
const location = { codeValueId: "812", code: "48250", scheme: "eat:auction-location-sigungu", label: "경남/김해시" };
const response = {
  areas: [area],
  organizations: [{ organizationId: "41", name: "김해삼계초등학교", area: location }],
  auctions: [{
    auctionId: "5847523",
    displayBidNumber: "E261215-706941-0",
    title: "2027년 1월 식자재 구매",
    organizationName: "김해삼계초등학교",
    deadlineAt: "2026-12-18T01:00:00Z",
    openedAt: null,
  }],
  meta: { asOf: "2026-12-16T09:00:00Z" },
};

describe("머리 찾기 계약(#938)", () => {
  test("지역·학교·공고 묶음을 숫자 id와 함께 싣는다", () => {
    expect(headSearchV1ResponseSchema.parse(response)).toEqual(response);
  });

  test("묶음마다 다섯 줄을 넘기지 않는다", () => {
    const six = Array.from({ length: 6 }, () => area);
    expect(headSearchV1ResponseSchema.safeParse({ ...response, areas: six }).success).toBe(false);
  });

  test("업체 묶음·고객 표지는 받지 않는다", () => {
    expect(headSearchV1ResponseSchema.safeParse({ ...response, firms: [] }).success).toBe(false);
    const organization = { ...response.organizations[0], isCustomer: true };
    expect(headSearchV1ResponseSchema.safeParse({ ...response, organizations: [organization] }).success).toBe(false);
  });

  test("검색어는 앞뒤 공백을 걷고 두 글자부터 예순네 글자까지 받는다", () => {
    expect(headSearchQuerySchema.parse({ q: "  김해 " })).toEqual({ q: "김해" });
    expect(headSearchQuerySchema.safeParse({ q: " 김 " }).success).toBe(false);
    expect(headSearchQuerySchema.safeParse({ q: "가".repeat(65) }).success).toBe(false);
    expect(headSearchQuerySchema.safeParse({ q: "김해", cursor: "1" }).success).toBe(false);
  });

  test("공개 registry가 search를 GET /api/v1/search로 싣는다", () => {
    const operation = searchV1Operations.search;
    expect(operation.method).toBe("get");
    expect(publicHttpOperationRegistry).toContain(operation);
  });
});
