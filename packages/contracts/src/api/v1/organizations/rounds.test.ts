import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { auctionRostersV1Operations } from "../auctions/list-auction-rosters.operations";
import { auctionRostersV1ResponseSchema } from "../auctions/list-auction-rosters.response";
import { operationBudgets } from "../../../operations/operation-budgets";
import { organizationBiddersV1ResponseSchema } from "./bidders.response";
import { organizationDetailV1Operations } from "./operations";
import { organizationBiddersQuerySchema, organizationRoundsQuerySchema } from "./rounds.query";
import { organizationRoundPointSchema, organizationRoundsV1ResponseSchema } from "./rounds.response";

const lineage = {
  buildId: "601",
  sourceReleaseId: "00000000-0000-4000-9000-000000001245",
  calcVersion: "org-round-summary-3",
  computedAt: "2026-12-15T03:00:00Z",
  coverage: null,
  regionScheme: null,
};
const rate = (value: string) => ({ value, unit: "percentage-points" });
const value = (rateValue: string, amount: string) => ({ rate: rate(rateValue), amount: { amount, currency: "KRW" } });

describe("학교 지난 회차 계약(#1245)", () => {
  test("공개 registry가 한 번만 갖고 detail 등급이며 기본 기간은 24달이다", () => {
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "listOrganizationRounds")).toHaveLength(1);
    expect(operationBudgets.listOrganizationRounds?.tier).toBe("detail");
    const rounds = organizationDetailV1Operations.listOrganizationRounds;
    expect(rounds.querySchema.parse(undefined)).toMatchObject({ period: "24m" });
    expect(rounds.buildPath({ path: { organizationId: "41" }, query: { period: "24m" } })).toBe("/api/v1/organizations/41/rounds?period=24m");
  });

  test("점 수는 점을 물었을 때만 받고 12건을 넘지 못하며 품목은 원자만 받는다", () => {
    expect(organizationRoundsQuerySchema.parse({ include: "points", pointsLimit: "12" })).toMatchObject({ include: ["points"], pointsLimit: 12 });
    expect(organizationRoundsQuerySchema.safeParse({ pointsLimit: "5" }).success).toBe(false);
    expect(organizationRoundsQuerySchema.safeParse({ include: "points", pointsLimit: "13" }).success).toBe(false);
    expect(organizationRoundsQuerySchema.parse({ items: "육류", itemUnknown: "include" })).toMatchObject({ items: ["육류"] });
    expect(organizationRoundsQuerySchema.safeParse({ items: "고기" }).success).toBe(false);
    expect(organizationRoundsQuerySchema.safeParse({ before: "2026-11-20" }).success).toBe(false);
    // 품목 모름만 보는 요청에 원자를 함께 보내면 서버가 한쪽을 말없이 버리게 되므로 400이다(분석 조건과 같은 규칙).
    expect(organizationRoundsQuerySchema.safeParse({ items: "육류", itemUnknown: "only" }).success).toBe(false);
    expect(organizationBiddersQuerySchema.safeParse({ items: "육류", itemUnknown: "only" }).success).toBe(false);
  });

  test("하한미달 판정은 점이나 명단 줄과 함께 물을 때만 받고, 묻지 않은 응답의 꼴은 그대로다(#1604)", () => {
    expect(organizationRoundsQuerySchema.parse({ include: ["points", "below-floor"] })).toMatchObject({ include: ["points", "below-floor"] });
    expect(organizationRoundsQuerySchema.safeParse({ include: "below-floor" }).success).toBe(false);
    const rosters = auctionRostersV1Operations.listAuctionRosters;
    expect(rosters.querySchema.parse({ ids: "8101", include: "below-floor" })).toEqual({ ids: ["8101"], include: ["below-floor"] });
    expect(rosters.querySchema.parse({ ids: "8101" })).toEqual({ ids: ["8101"] });
    expect(rosters.querySchema.safeParse({ ids: "8101", include: "floor" }).success).toBe(false);
    const point = { supplierPartyId: "7702", rate: rate("88.0000") };
    for (const body of [point, { ...point, belowFloor: true }, { ...point, belowFloor: null }]) {
      expect(organizationRoundPointSchema.parse(body)).toEqual(body);
    }
  });

  test("기간을 한 시각의 앞뒤로 옮기는 요청은 그 앞까지만 보는 요청과 함께 오지 못한다(#1610)", () => {
    const around = "2023-05-10T02:00:00Z";
    expect(organizationRoundsQuerySchema.parse({ around })).toEqual({ period: "24m", around });
    expect(organizationRoundsQuerySchema.safeParse({ around: "2023-05-10" }).success).toBe(false);
    expect(organizationRoundsQuerySchema.safeParse({ around, before: around }).success).toBe(false);
    expect(organizationRoundsQuerySchema.safeParse({ around, before: around, include: "points" }).success).toBe(false);
  });

  test("회차 줄은 장부와 같은 결과·하한 꼴이고 점은 물은 회차에만 업체 id와 기초금액 대비 %로 싣는다", () => {
    const body = {
      rounds: [{
        auctionId: "8101",
        openedAt: "2026-11-20T02:00:00Z",
        displayBidNo: null,
        items: ["육류"],
        floorRate: { value: "88.000", unit: "percentage-points" },
        baseAmount: { amount: "1000000.00", currency: "KRW" },
        floor: value("88.0000", "880000.00"),
        outcome: { state: "awarded", winning: value("89.0010", "890010.00") },
        winner: { supplierPartyId: "7701", name: "가나푸드" },
        bidderCount: 3,
        points: [{ supplierPartyId: "7702", rate: rate("89.0020") }],
      }, {
        auctionId: "8104",
        openedAt: "2026-09-08T05:00:00Z",
        displayBidNo: null,
        items: [],
        floorRate: null,
        baseAmount: { amount: "500000.00", currency: "KRW" },
        floor: null,
        outcome: { state: "undetermined" },
        winner: null,
        bidderCount: 0,
      }],
      facets: {
        items: ["육류", "가금류", "농산물", "수산물", "가공식품", "김치류", "곡류", "우유류"].map((item) => ({ item, count: item === "육류" ? 1 : 0 })),
        itemUnobserved: 1,
      },
      meta: {
        asOf: "2026-12-15T03:00:00Z",
        window: { openedFrom: "2024-12-31T15:00:00Z", openedBefore: "2026-12-15T02:40:00Z" },
        lineage,
        sampleCount: 2,
      },
    };
    expect(organizationRoundsV1ResponseSchema.parse(body)).toEqual(body);
    expect(organizationRoundsV1ResponseSchema.safeParse({ ...body, rounds: [{ ...body.rounds[0], customerAssigned: true }] }).success).toBe(false);
    const collected = { ...body, meta: { ...body.meta, collected: { publicationsAfterBuild: 2, resultsThrough: "2026-12-15T02:31:00Z" } } };
    expect(organizationRoundsV1ResponseSchema.parse(collected)).toEqual(collected);
  });

  test("결과 수집의 범위는 점과 따로 또는 함께 물을 수 있고, 물었을 때만 온다(#1359)", () => {
    expect(organizationRoundsQuerySchema.parse({ include: "collected" })).toMatchObject({ include: ["collected"] });
    expect(organizationRoundsQuerySchema.parse({ include: ["points", "collected"], pointsLimit: "3" })).toMatchObject({ include: ["points", "collected"], pointsLimit: 3 });
    expect(organizationRoundsQuerySchema.safeParse({ include: "collected", pointsLimit: "3" }).success).toBe(false);
    expect(organizationBiddersQuerySchema.parse({ include: ["floor-split", "collected"] })).toEqual({ include: ["floor-split", "collected"] });
  });
});

describe("자주 넣는 업체 opt-in(#1245)", () => {
  test("query 없이 부르는 옛 web은 그대로 받고 기간·품목·하한 나눔은 보낼 때만 걸린다", () => {
    const bidders = organizationDetailV1Operations.listOrganizationBidders;
    expect(bidders.querySchema.parse(undefined)).toBeUndefined();
    expect(organizationBiddersQuerySchema.parse({ period: "24m", items: "농산물", include: "floor-split" }))
      .toEqual({ period: "24m", items: ["농산물"], include: ["floor-split"] });
    expect(organizationBiddersQuerySchema.safeParse({ include: "rank" }).success).toBe(false);
  });

  test("하한 나눔 칸과 품목 meta는 선택이라 옛 응답도 그대로 통과한다", () => {
    const meta = { asOf: "2026-12-15T03:00:00Z", window: { fromMonth: "2025-01", throughMonth: "2026-12" }, lineage, auctionCount: 3, bidderCount: 1 };
    const old = { bidders: [{ supplierPartyId: "7702", name: null, bidCount: 3, wonCount: 0 }], meta };
    expect(organizationBiddersV1ResponseSchema.parse(old)).toEqual(old);
    const split = {
      bidders: [{ ...old.bidders[0], aboveFloorCount: 1, belowFloorCount: 0, undeterminedCount: 2 }],
      meta: { ...meta, items: ["농산물"], itemUnknown: "include", roundSummaryBuild: lineage },
    };
    expect(organizationBiddersV1ResponseSchema.parse(split)).toEqual(split);
    const collected = { ...old, meta: { ...meta, collected: { publicationsAfterBuild: 0, resultsThrough: null } } };
    expect(organizationBiddersV1ResponseSchema.parse(collected)).toEqual(collected);
  });
});

describe("여러 공고 명단 계약(#1245)", () => {
  test("공고 id는 1~48건이고 `auctions/{auctionId}`와 겹치지 않는 자원에 산다", () => {
    const rosters = auctionRostersV1Operations.listAuctionRosters;
    expect(rosters.buildPath({ path: undefined, query: { ids: ["8101", "8102"] } })).toBe("/api/v1/auction-rosters?ids=8101&ids=8102");
    expect(rosters.querySchema.parse({ ids: "8101" })).toEqual({ ids: ["8101"] });
    const ids = (length: number) => Array.from({ length }, (_, index) => String(index + 1));
    expect(rosters.querySchema.safeParse({ ids: ids(48) }).success).toBe(true);
    expect(rosters.querySchema.safeParse({ ids: ids(49) }).success).toBe(false);
    expect(rosters.querySchema.safeParse({}).success).toBe(false);
    expect(operationBudgets.listAuctionRosters?.tier).toBe("detail");
  });

  test("공고마다 명단·대기·없음 가운데 하나이고 명단 줄은 기초금액 대비 %와 넣은 금액이다", () => {
    const body = {
      rosters: [
        {
          auctionId: "8101",
          state: "observed",
          rows: [{ supplierPartyId: "7702", name: "가나푸드", amount: { amount: "890020.00", currency: "KRW" }, rate: rate("89.0020"), rank: 1, submittedAt: null }],
        },
        { auctionId: "8105", state: "pending" },
        { auctionId: "999", state: "not-found" },
      ],
      meta: { asOf: "2026-12-15T03:00:00Z", roundSummaryBuild: lineage },
    };
    expect(auctionRostersV1ResponseSchema.parse(body)).toEqual(body);
    expect(auctionRostersV1ResponseSchema.safeParse({ ...body, rosters: [{ auctionId: "8105", state: "pending", rows: [] }] }).success).toBe(false);
  });
});
