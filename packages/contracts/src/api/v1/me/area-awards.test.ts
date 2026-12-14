import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myAreaAwardsQuerySchema, myAreaAwardsV1Operations } from "./area-awards.operations";
import { myAreaAwardRowSchema, myAreaAwardsV1ResponseSchema } from "./area-awards.response";

const area = { codeValueId: "15653", code: "15060", scheme: "eat:eligibility-area", label: "경남/김해시" };

const row = {
  auctionId: "7",
  openedAt: "2026-11-18T02:00:00Z",
  organization: { organizationId: "3", label: "주촌초등학교" },
  displayBidNo: "20261118-01",
  title: "11월 육류",
  eligibilityAreas: [area],
  winner: { supplierPartyId: "55", name: "가나식품" },
  participantCount: 9,
  awardedRate: { value: "88.1234", unit: "percentage-points" },
};

describe("내 지역 다른 공고 query(#924)", () => {
  test("사업장·찾기·쪽 키를 받고 지역은 받지 않는다", () => {
    expect(myAreaAwardsQuerySchema.parse({ businessId: "101", q: "주촌", cursor: "7" })).toEqual({ businessId: ["101"], q: "주촌", cursor: "7" });
    expect(myAreaAwardsQuerySchema.safeParse({ eligibilityAreaId: "15653" }).success).toBe(false);
    expect(myAreaAwardsQuerySchema.safeParse({ cursor: "7-101" }).success).toBe(false);
  });
});

describe("내 지역 다른 공고 응답(#924)", () => {
  test("줄은 낙찰 업체 id·이름, 참여 업체 수, 기초금액 대비 낙찰 값을 싣는다", () => {
    expect(myAreaAwardRowSchema.parse(row)).toEqual(row);
    expect(myAreaAwardRowSchema.parse({ ...row, winner: null, awardedRate: null }).winner).toBeNull();
    expect(myAreaAwardRowSchema.safeParse({ ...row, winner: { name: "가나식품" } }).success).toBe(false);
  });

  test("한 장은 기간·사업장 지역 출처·옛 코드 표시·총수·쪽·근거를 싣는다", () => {
    const response = {
      period: { fromDate: "2026-10-20", throughDate: "2026-11-18" },
      businesses: [{ businessId: "101", areaSource: "past-bids" }],
      areas: [{ area, inUse: true }, { area: { ...area, codeValueId: "15600", code: "05000", label: "광주/전체" }, inUse: false }],
      total: 1,
      rows: [row],
      nextCursor: null,
      meta: { asOf: "2026-11-18T03:00:00Z", calculationVersion: "area-awards-1", roundSummaryBuildId: "40" },
    };
    expect(myAreaAwardsV1ResponseSchema.parse(response)).toEqual(response);
    expect(myAreaAwardsV1ResponseSchema.safeParse({ ...response, rows: Array.from({ length: 31 }, () => row) }).success).toBe(false);
  });

  test("operation은 공개 registry에 있다", () => {
    expect(publicHttpOperationRegistry.map((operation) => operation.operationId)).toContain("listMyAreaAwards");
    expect(myAreaAwardsV1Operations.listMyAreaAwards.buildPath({ path: undefined, query: { q: "주촌" } }))
      .toBe("/api/v1/me/area-awards?q=%EC%A3%BC%EC%B4%8C");
  });
});
