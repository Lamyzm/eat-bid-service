import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../../registry";
import { myAuctionV1Operations } from "./operations";
import { myAuctionBidValuesV1ResponseSchema } from "./bid-values.response";
import { myAuctionOutcomeV1ResponseSchema } from "./outcome.response";

const value = { rate: { value: "90.4120", unit: "percentage-points" }, amount: { amount: "9041200.00", currency: "KRW" } };

const row = {
  businessId: "101",
  result: "above-floor",
  bid: value,
  rank: { rank: 2, of: 9 },
  gapPp: { value: "0.4100", unit: "percentage-points" },
  shownValue: { state: "value", value, modelVersion: "0123456789ab" },
  sameAsShown: true,
};

const opened = {
  state: "opened",
  asOf: "2026-11-18T03:00:00Z",
  openedAt: "2026-11-18T02:00:00Z",
  outcome: { state: "awarded", winning: { ...value, rate: { value: "90.0020", unit: "percentage-points" } } },
  floor: value,
  bidderCount: 9,
  rows: [row, { ...row, businessId: "102", result: "not-bid", bid: null, rank: null, gapPp: null, sameAsShown: null }],
  meta: { calculationVersion: "auction-ledger-4", roundSummaryBuildId: "40", learnedValueBuild: null },
};

describe("공고 상세 사업장별 결과 응답(#931)", () => {
  test("개찰 결과는 사업장마다 넣은 값·결과·순위·낙찰과의 %p 차·보인 값과 같은지를 싣고 안 넣음도 한 줄이다", () => {
    expect(myAuctionOutcomeV1ResponseSchema.parse(opened)).toEqual(opened);
    expect(myAuctionOutcomeV1ResponseSchema.safeParse({ ...opened, rows: [{ ...row, result: "skipped" }] }).success).toBe(false);
  });

  test("명단 대기는 결과 없이 개찰 시각과 명단 예상 시각만 싣는다", () => {
    const pending = {
      state: "roster-pending",
      asOf: "2026-11-18T02:10:00Z",
      openedAt: "2026-11-18T02:00:00Z",
      rosterExpectedAt: "2026-11-18T02:20:00Z",
      businessIds: ["101", "102"],
    };
    expect(myAuctionOutcomeV1ResponseSchema.parse(pending)).toEqual(pending);
    expect(myAuctionOutcomeV1ResponseSchema.safeParse({ ...pending, rows: opened.rows }).success).toBe(false);
  });

  test("결과 줄에는 다른 업체의 고객 여부 칸이 없다", () => {
    expect(myAuctionOutcomeV1ResponseSchema.safeParse({ ...opened, rows: [{ ...row, winnerIsCustomer: false }] }).success).toBe(false);
  });
});

describe("공고 상세 사업장별 값 칸 응답(#931)", () => {
  test("열리지 않은 공고는 칸이 없고, 열린 공고는 넣을 공고와 같은 칸 꼴을 싣는다", () => {
    expect(myAuctionBidValuesV1ResponseSchema.parse({ state: "not-open" })).toEqual({ state: "not-open" });
    const open = {
      state: "open",
      cells: [{ registeredBusinessId: "101", cell: { state: "not-offered" } }],
      computedAt: null,
      asOf: "2026-11-18T01:00:00Z",
    };
    expect(myAuctionBidValuesV1ResponseSchema.safeParse(open).success).toBe(true);
  });

  test("두 operation은 공고 id path로 공개 registry에 있다", () => {
    const ids = publicHttpOperationRegistry.map((operation) => operation.operationId);
    expect(ids).toEqual(expect.arrayContaining(["getMyAuctionBidValues", "getMyAuctionOutcome"]));
    expect(myAuctionV1Operations.getMyAuctionOutcome.buildPath({ path: { auctionId: "900" }, query: undefined }))
      .toBe("/api/v1/me/auctions/900/outcome");
  });
});
