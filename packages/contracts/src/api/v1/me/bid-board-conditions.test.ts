import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myBidBoardArrivalsQuerySchema, myBidBoardArrivalsV1Operations } from "./bid-board-arrivals.operations";
import { myBidBoardArrivalsV1ResponseSchema } from "./bid-board-arrivals.response";
import { bidBoardConditionQuerySchema } from "./bid-board-conditions.query";
import { myBidBoardFacetsV1Operations } from "./bid-board-facets.operations";
import { myBidBoardFacetsV1ResponseSchema } from "./bid-board-facets.response";
import { myBidBoardQuerySchema } from "./bid-board.operations";
import { bidBoardBusinessCellSchema, bidBoardValueCellSchema } from "./bid-board.response";

const position = { amount: { amount: "7761885.00", currency: "KRW" }, baseRelativeRate: { value: "88.6410", unit: "percentage-points" } };

describe("넣을 공고 조건 query(#919)", () => {
  test("사업장·참가제한지역은 한 값도 배열로 받고 숫자 id만 받는다", () => {
    expect(bidBoardConditionQuerySchema.parse({ businessId: "101", eligibilityAreaId: ["15653", "15660"] }))
      .toEqual({ businessId: ["101"], eligibilityAreaId: ["15653", "15660"] });
    expect(bidBoardConditionQuerySchema.safeParse({ businessId: "가나식품" }).success).toBe(false);
    expect(bidBoardConditionQuerySchema.safeParse({ eligibilityAreaId: "0" }).success).toBe(false);
  });

  test("마감 칩은 어휘 안의 넷만, 검색어는 빈 글을 받지 않는다", () => {
    expect(bidBoardConditionQuerySchema.parse({ due: "3d", q: "주촌" })).toEqual({ due: "3d", q: "주촌" });
    expect(bidBoardConditionQuerySchema.safeParse({ due: "2d" }).success).toBe(false);
    expect(bidBoardConditionQuerySchema.safeParse({ q: "" }).success).toBe(false);
    expect(bidBoardConditionQuerySchema.safeParse({ q: "가".repeat(101) }).success).toBe(false);
  });

  test("목록은 다시 읽을 id와 쪽 나눔을 opt-in으로 받고, 쪽 모드는 마감 묶음 하나뿐이다", () => {
    expect(myBidBoardQuerySchema.parse({ ids: "7", page: "deadline-groups", cursor: "12", include: "business-cells" }))
      .toMatchObject({ ids: ["7"], page: "deadline-groups", cursor: "12", include: ["business-cells"] });
    expect(myBidBoardQuerySchema.safeParse({ page: "numbers" }).success).toBe(false);
    expect(myBidBoardQuerySchema.safeParse({ ids: Array.from({ length: 101 }, (_, index) => String(index + 1)) }).success).toBe(false);
  });

  test("바뀐 줄은 보낸 build id가 있어야 한다", () => {
    expect(myBidBoardArrivalsQuerySchema.safeParse({}).success).toBe(false);
    expect(myBidBoardArrivalsQuerySchema.parse({ sinceBuildId: "31", businessId: "101" })).toEqual({ sinceBuildId: "31", businessId: ["101"] });
  });
});

describe("넣을 공고 사업장 칸(#502·#505)", () => {
  test("값 칸은 전국 값의 까닭을 넣은 기록 건수나 첫 품목으로 싣고, 다른 방법은 null이다", () => {
    for (const nationalReason of [{ reason: "few-bids", bidCount: 0 }, { reason: "first-item" }, null]) {
      expect(bidBoardValueCellSchema.safeParse({ state: "value", method: "national-rule", position, nationalReason }).success).toBe(true);
    }
    expect(bidBoardValueCellSchema.safeParse({ state: "value", method: "learned", position }).success).toBe(false);
    expect(bidBoardValueCellSchema.safeParse({ state: "value", method: "national-rule", position, nationalReason: { reason: "few-bids" } }).success)
      .toBe(false);
  });

  test("값을 받지 않는 칸은 까닭이 넣을 지역 미정 하나뿐이고, 지역 밖 칸은 값을 싣지 않는다", () => {
    expect(bidBoardValueCellSchema.safeParse({ state: "not-receiving", reason: "area-unset" }).success).toBe(true);
    expect(bidBoardValueCellSchema.safeParse({ state: "not-receiving", reason: "owner-paused" }).success).toBe(false);
    expect(bidBoardValueCellSchema.safeParse({ state: "out-of-area" }).success).toBe(true);
    expect(bidBoardValueCellSchema.safeParse({ state: "out-of-area", position }).success).toBe(false);
  });

  test("칸은 등록 사업장 id로 짝짓는다", () => {
    expect(bidBoardBusinessCellSchema.safeParse({ registeredBusinessId: "101", cell: { state: "no-pass" } }).success).toBe(true);
    expect(bidBoardBusinessCellSchema.safeParse({ registeredBusinessId: "가나식품", cell: { state: "no-pass" } }).success).toBe(false);
  });
});

describe("넣을 공고 건수·바뀐 줄 응답", () => {
  test("건수는 축마다 id와 수만 싣는다", () => {
    const facets = {
      asOf: "2026-11-18T00:30:00Z",
      openAuctionBuildId: "31",
      total: 4,
      byBusiness: [{ businessId: "101", count: 4 }],
      byArea: [{ eligibilityAreaId: "15653", count: 4 }],
      byItem: [{ item: "육류", count: 3 }],
      byDue: [{ due: "30d", count: 4 }],
    };
    expect(myBidBoardFacetsV1ResponseSchema.parse(facets)).toEqual(facets);
    expect(myBidBoardFacetsV1ResponseSchema.safeParse({ ...facets, byArea: [{ label: "경남/김해시", count: 4 }] }).success).toBe(false);
  });

  test("바뀐 줄은 id만 싣거나 다시 읽기 하나다", () => {
    const rows = { kind: "rows", ids: [{ auctionId: "5", arrivedAt: null }], throughBuildId: "31", asOf: "2026-11-18T00:30:00Z" };
    expect(myBidBoardArrivalsV1ResponseSchema.parse(rows)).toEqual(rows);
    expect(myBidBoardArrivalsV1ResponseSchema.parse({ kind: "reload", asOf: "2026-11-18T00:30:00Z" }).kind).toBe("reload");
    expect(myBidBoardArrivalsV1ResponseSchema.safeParse({ ...rows, ids: [{ auctionId: "5", arrivedAt: null, title: "공고" }] }).success)
      .toBe(false);
  });

  test("두 경로를 server 소유 operation에서 파생한다", () => {
    expect(myBidBoardFacetsV1Operations.getMyBidBoardFacets.buildPath({ path: undefined })).toBe("/api/v1/me/bid-board/facets");
    expect(myBidBoardArrivalsV1Operations.listMyBidBoardArrivals.buildPath({ path: undefined, query: { sinceBuildId: "31" } }))
      .toBe("/api/v1/me/bid-board/arrivals?sinceBuildId=31");
    for (const operationId of ["getMyBidBoardFacets", "listMyBidBoardArrivals"]) {
      const found = publicHttpOperationRegistry.filter((candidate) => candidate.operationId === operationId);
      expect(found.map((candidate) => candidate.implementationOwner)).toEqual(["server"]);
    }
  });
});
