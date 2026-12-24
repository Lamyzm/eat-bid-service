import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { AUCTION_ITEM_ATOMS } from "../../../values/auction-item";
import { maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { publicHttpOperationRegistry } from "../../registry";
import { myBidHistorySummaryQuerySchema, myBidHistorySummaryV1Operations } from "./bid-history-summary.operations";
import { BID_HISTORY_STATES, myBidHistorySummaryV1ResponseSchema } from "./bid-history-summary.response";

const lineage = {
  buildId: "61",
  sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f",
  calcVersion: "mart-r13",
  computedAt: "2026-12-23T00:10:00Z",
  coverage: "complete",
  regionScheme: null,
};
const area = { codeValueId: "7001", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" };
const counted = {
  state: "counted",
  noticeCount: 5,
  areas: [{ area, count: 4 }],
  unknownAreaCount: 1,
  items: [{ itemCodeValueId: "9001", item: "육류", count: 2 }],
  emptyItemCount: 2,
  unknownItemCount: 1,
};
const nothing = { noticeCount: 0, areas: [], unknownAreaCount: 0, items: [], emptyItemCount: 0, unknownItemCount: 0 };
const body = {
  window: { openedFrom: "2025-12-24T15:00:00Z", openedBefore: "2026-12-24T03:00:00Z" },
  total: counted,
  businesses: [
    { businessId: "3", ...counted },
    { businessId: "4", state: "no-bids", ...nothing },
    { businessId: "5", state: "not-linked", ...nothing },
  ],
  meta: {
    asOf: "2026-12-24T03:00:00Z",
    calculationVersion: "bid-history-1",
    firmRoundBuild: lineage,
    eligibilityRoundBuild: lineage,
    roundSummaryBuild: lineage,
  },
};

describe("지난 1년 넣은 공고 요약 operation 계약(#1325)", () => {
  test("공개 registry가 한 번만 갖고 예산 등급이 있으며 path는 계약이 만든다", () => {
    const summarize = myBidHistorySummaryV1Operations.summarizeMyBidHistory;
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "summarizeMyBidHistory")).toHaveLength(1);
    expect(operationBudgets.summarizeMyBidHistory?.tier).toBe("analysis");
    expect(summarize.buildPath({ path: undefined, query: {} })).toBe("/api/v1/me/bid-history-summary");
    expect(summarize.buildPath({ path: undefined, query: { businessId: ["3", "4"] } })).toBe("/api/v1/me/bid-history-summary?businessId=3&businessId=4");
  });

  test("사업장 조건은 선택이고 하나만 보내도 배열로 읽으며 모르는 조건은 거부한다", () => {
    expect(myBidHistorySummaryQuerySchema.parse({ businessId: "3" })).toEqual({ businessId: ["3"] });
    expect(myBidHistorySummaryQuerySchema.parse({})).toEqual({});
    expect(myBidHistorySummaryQuerySchema.safeParse({ businessId: "03" }).success).toBe(false);
    expect(myBidHistorySummaryQuerySchema.safeParse({ months: "12" }).success).toBe(false);
  });

  test("합친 수와 사업장마다의 수가 같은 칸을 갖고 기록이 없는 사업장도 까닭과 함께 싣는다", () => {
    expect(myBidHistorySummaryV1ResponseSchema.parse(body)).toEqual(body);
    expect(BID_HISTORY_STATES).toEqual(["counted", "no-bids", "not-linked", "not-computed"]);
    expect(myBidHistorySummaryV1ResponseSchema.safeParse({
      ...body,
      businesses: [{ businessId: "4", ...nothing }],
    }).success).toBe(false);
  });

  test("지역은 열린 공고 목록 조건의 상한까지, 품목은 여덟 원자까지만 받는다", () => {
    const withTotal = (total: unknown) => myBidHistorySummaryV1ResponseSchema.safeParse({ ...body, total }).success;
    const areas = (length: number) => Array.from({ length }, () => ({ area, count: 1 }));
    expect(withTotal({ ...counted, areas: areas(maxEligibilityAreaSelection) })).toBe(true);
    expect(withTotal({ ...counted, areas: areas(maxEligibilityAreaSelection + 1) })).toBe(false);
    expect(withTotal({ ...counted, items: Array.from({ length: AUCTION_ITEM_ATOMS.length + 1 }, () => counted.items[0]) })).toBe(false);
    expect(withTotal({ ...counted, items: [{ itemCodeValueId: "9001", item: "축산", count: 1 }] })).toBe(false);
  });
});
