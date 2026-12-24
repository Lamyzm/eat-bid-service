import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myWinnerRankingQuerySchema, myWinnerRankingV1Operations } from "./winner-ranking.operations";
import { maxWinnerRankingTop, myWinnerRankingV1ResponseSchema } from "./winner-ranking.response";

const ranking = myWinnerRankingV1Operations.getMyWinnerRanking;
const parse = (query: unknown) => ranking.querySchema.safeParse(query);

const rank = (position: number, supplierPartyId: string, auctionCount: number, businessId: string | null = null) =>
  ({ rank: position, supplierPartyId, name: "가나푸드", auctionCount, businessId });

const response = {
  fromMonth: "2026-01",
  throughMonth: "2026-12",
  entered: 7,
  awarded: 6,
  winnerCount: 4,
  top: [rank(1, "7701", 2, "3"), rank(1, "9001", 2), rank(3, "9002", 1)],
  businesses: [{ businessId: "3", linked: true, rank: 1, auctionCount: 2 }, { businessId: "5", linked: false, rank: null, auctionCount: 0 }],
  basis: { asOf: "2026-12-03T03:00:00Z", calculationVersion: "winners-1+periods-1", roundSummaryBuildId: "601" },
};

describe("낙찰 업체 순위 operation 계약(#1242)", () => {
  test("공개 registry가 순위를 한 번만 갖고 analysis 등급으로 선언하며 path는 계약이 만든다", () => {
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "getMyWinnerRanking")).toHaveLength(1);
    expect(operationBudgets.getMyWinnerRanking?.tier).toBe("analysis");
    expect(ranking.buildPath({ path: undefined, query: { include: ["cumulative"], winnerId: "9001" } }))
      .toBe("/api/v1/me/winner-ranking?include=cumulative&winnerId=9001");
  });

  test("구간·사업장·누적·고른 업체는 모두 opt-in이고 한 값도 배열로 편다", () => {
    expect(parse(undefined)).toMatchObject({ success: true, data: {} });
    expect(parse({ businessId: "3", include: "cumulative", winnerId: "9001" }))
      .toMatchObject({ success: true, data: { businessId: ["3"], include: ["cumulative"], winnerId: "9001" } });
    expect(parse({ include: ["title"], winnerId: "9001" })).toMatchObject({ success: true, data: { include: ["title"] } });
    expect(parse({ fromMonth: "2026-01", throughMonth: "2026-12" }).success).toBe(true);
    expect(parse({ include: ["cumulative", "collected"] })).toMatchObject({ success: true, data: { include: ["cumulative", "collected"] } });
  });

  test("시간순이 아닌 구간·기록 첫 달보다 앞에서 끝나는 구간·모르는 덧붙임·0 업체 id는 400 대상이다", () => {
    const reversed = myWinnerRankingQuerySchema.safeParse({ fromMonth: "2026-12", throughMonth: "2026-01" });
    expect(reversed.success).toBe(false);
    expect(reversed.error?.issues.map((issue) => issue.path.join("."))).toEqual(["throughMonth"]);
    expect(parse({ throughMonth: "2017-11" }).success).toBe(false);
    expect(parse({ include: "winners" }).success).toBe(false);
    expect(parse({ winnerId: "0" }).success).toBe(false);
  });

  test("응답은 순위 줄과 사업장 순위를 싣고 누적·고른 업체 칸은 물었을 때만 있다", () => {
    expect(myWinnerRankingV1ResponseSchema.parse(response)).toEqual(response);
    const collected = { resultsThrough: "2026-12-03T02:41:07.12Z", publicationsAfterBuild: 2 };
    expect(myWinnerRankingV1ResponseSchema.parse({ ...response, basis: { ...response.basis, collected } }).basis.collected).toEqual(collected);
    expect(myWinnerRankingV1ResponseSchema.safeParse({ ...response, top: [rank(0, "7701", 2)] }).success).toBe(false);
    expect(myWinnerRankingV1ResponseSchema.safeParse({ ...response, top: Array.from({ length: maxWinnerRankingTop + 1 }, (_, index) => rank(1, String(index + 1), 1)) }).success)
      .toBe(false);

    const cumulative = {
      months: [{ month: "2026-11", top: [rank(1, "7701", 2, "3")] }, { month: "2026-12", top: [rank(1, "7701", 2, "3"), rank(2, "9002", 1)] }],
      series: [{ supplierPartyId: "7701", name: "가나푸드", counts: [2, 2], ranks: [1, 1] }, { supplierPartyId: "5", name: null, counts: [0, 1], ranks: [null, 13] }],
    };
    const value = { rate: { value: "89.1000", unit: "percentage-points" }, amount: { amount: "891000.00", currency: "KRW" } };
    const winner = {
      supplierPartyId: "9001",
      name: null,
      rank: 1,
      auctionCount: 2,
      total: 1,
      medianAboveFloor: { value: "0.1200", unit: "percentage-points" },
      medianCount: 1,
      auctions: [{
        auctionId: "8001",
        openedAt: "2026-11-05T05:00:00Z",
        organization: { organizationId: "41", label: "다래초등학교" },
        itemLabel: "육류",
        bidderCount: null,
        floor: value,
        winning: value,
        mine: [{ businessId: "3", value: null, result: "below-floor" }],
      }],
    };
    expect(myWinnerRankingV1ResponseSchema.parse({ ...response, cumulative, winner })).toEqual({ ...response, cumulative, winner });
    // 달별 순위는 1위부터이고, 첫 낙찰 전 달만 null이다.
    expect(myWinnerRankingV1ResponseSchema.safeParse({ ...response, cumulative: { ...cumulative, series: [{ ...cumulative.series[0], ranks: [0, 1] }] } }).success).toBe(false);
    // 고른 업체의 공고에는 넣은 내 사업장 줄이 하나 이상 있다.
    expect(myWinnerRankingV1ResponseSchema.safeParse({ ...response, winner: { ...winner, auctions: [{ ...winner.auctions[0], mine: [] }] } }).success).toBe(false);
  });
});
