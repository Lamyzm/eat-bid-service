import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { searchDirectoryQuerySchema } from "./directory.resource";
import { directoryV1Operations } from "./operations";
import { searchDirectoryV1ResponseSchema } from "./search-directory.response";

const search = directoryV1Operations.searchDirectory;

const response = {
  query: { q: "김해", kind: null },
  asOf: "2026-12-11T03:00:00Z",
  organizations: {
    totalCount: 41,
    rows: [{
      organizationId: "8801",
      label: "김해중앙초등학교",
      openAuctionCount: 2,
      openAuctions: [{
        auctionAttemptId: "10475530",
        title: "2026년 12월 김해중앙초 식재료(축산)",
        displayBidNo: "E261211-706791-0",
        closesAt: "2026-12-14T01:00:00Z",
        floorRate: { value: "90.000", unit: "percentage-points" },
      }],
    }],
  },
  areas: {
    totalCount: 1,
    window: { fromMonth: "2025-12", throughMonth: "2026-11" },
    floorRate: { value: "90.000", unit: "percentage-points" },
    roundSummaryBuildId: "212",
    rows: [{ area: { codeValueId: "460", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }, auctionCount: 1392 }],
  },
  auctions: { totalCount: 0, rows: [] },
};

describe("머리 검색 operation 계약", () => {
  test("공개 registry가 searchDirectory를 한 번만 갖고 경로는 directory다", () => {
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "searchDirectory");
    expect(found.length).toBe(1);
    expect(search.method).toBe("get");
    expect(search.openApiPath).toBe("/api/v1/directory");
    expect(search.problemStatuses).toEqual([400, 401, 500, 503]);
  });

  test("검색어는 두 글자부터 받고 종류는 고르지 않아도 된다", () => {
    expect(searchDirectoryQuerySchema.safeParse({ q: "김" }).success).toBe(false);
    expect(searchDirectoryQuerySchema.safeParse({ q: "김해" }).success).toBe(true);
    expect(searchDirectoryQuerySchema.safeParse({ q: "E261211-706791", kind: "auction" }).success).toBe(true);
    // 업체 종류는 이름 목록 사본이 생기기 전이라 아직 받지 않는다.
    expect(searchDirectoryQuerySchema.safeParse({ q: "김해", kind: "firm" }).success).toBe(false);
  });

  test("응답은 묶음마다 전체 수와 줄을 싣고 묻지 않은 묶음은 null로 말한다", () => {
    expect(searchDirectoryV1ResponseSchema.safeParse(response).success).toBe(true);
    expect(searchDirectoryV1ResponseSchema.safeParse({
      ...response,
      query: { q: "김해", kind: "area" },
      organizations: null,
      auctions: null,
    }).success).toBe(true);
  });

  test("지역 묶음은 센 창과 하한율 없이 수를 싣지 못한다", () => {
    const { window: _window, ...withoutWindow } = response.areas;
    expect(searchDirectoryV1ResponseSchema.safeParse({ ...response, areas: withoutWindow }).success).toBe(false);
  });
});
