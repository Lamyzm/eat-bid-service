import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myNoticeValuesQuerySchema, myNoticeValuesV1Operations } from "./notice-values.operations";
import { maxNoticeValueIds, myNoticeValuesV1ResponseSchema } from "./notice-values.response";
import { myRecentBidAreasQuerySchema, myRecentBidAreasV1Operations } from "./recent-bid-areas.operations";
import { myRecentBidAreasV1ResponseSchema } from "./recent-bid-areas.response";

const values = myNoticeValuesV1Operations.getMyNoticeValues;
const issuePaths = (query: unknown) => myNoticeValuesQuerySchema.safeParse(query).error?.issues.map((issue) => issue.path.join(".")) ?? [];

const won = (amount: string) => ({ amount, currency: "KRW" });
const position = (rate: string, amount: string) => ({ amount: won(amount), baseRelativeRate: { value: rate, unit: "percentage-points" } });
const lineage = {
  buildId: "601",
  sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f",
  calcVersion: "mart-r2",
  computedAt: "2026-12-23T00:10:00Z",
  coverage: "partial",
  regionScheme: "eat:auction-location-sigungu",
};
const response = {
  rows: [{
    auctionId: "8001",
    national: { state: "value", position: position("89.5000", "895000.00") },
    businesses: [
      { businessId: "3", cell: { state: "value", method: "learned", position: position("89.2100", "892100.00"), nationalReason: null } },
      { businessId: "5", cell: { state: "value", method: "national-rule", position: position("89.5000", "895000.00"), nationalReason: { reason: "few-bids", bidCount: 4 } } },
    ],
    summary: { kind: "business-range", low: position("89.2100", "892100.00"), high: position("89.5000", "895000.00") },
  }],
  businesses: [{ businessId: "3", linked: true }, { businessId: "5", linked: true }],
  meta: { asOf: "2026-12-23T03:00:00Z", calculationVersion: "notice-values-1", openAuctionSnapshotBuild: lineage },
};

describe("넣을 공고 보이는 쪽 값 operation 계약(#1246)", () => {
  test("공개 registry가 한 번만 갖고 analysis 등급이며 path는 계약이 만든다", () => {
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "getMyNoticeValues")).toHaveLength(1);
    expect(operationBudgets.getMyNoticeValues?.tier).toBe("analysis");
    expect(values.buildPath({ path: undefined, query: { ids: ["8001", "8002"] } })).toBe("/api/v1/me/notice-values?ids=8001&ids=8002");
  });

  test("공고 id는 1~100건이고 방식별 값은 공고 하나에만 묻는다", () => {
    expect(myNoticeValuesQuerySchema.parse({ ids: "8001" })).toMatchObject({ ids: ["8001"] });
    expect(issuePaths({})).toEqual(["ids"]);
    expect(myNoticeValuesQuerySchema.safeParse({ ids: Array.from({ length: maxNoticeValueIds + 1 }, (_, index) => String(index + 1)) }).success).toBe(false);
    expect(myNoticeValuesQuerySchema.parse({ ids: "8001", include: "value-models" })).toMatchObject({ include: ["value-models"] });
    expect(issuePaths({ ids: ["8001", "8002"], include: "value-models" })).toEqual(["include"]);
  });

  test("사업장 칸에는 지역 갈래가 없고 표 한 칸은 네 갈래다", () => {
    expect(myNoticeValuesV1ResponseSchema.parse(response)).toEqual(response);
    const outOfArea = { ...response, rows: [{ ...response.rows[0]!, businesses: [{ businessId: "3", cell: { state: "out-of-area" } }] }] };
    expect(myNoticeValuesV1ResponseSchema.safeParse(outOfArea).success).toBe(false);
    const notReceiving = { ...response, rows: [{ ...response.rows[0]!, businesses: [{ businessId: "3", cell: { state: "not-receiving", reason: "area-unset" } }] }] };
    expect(myNoticeValuesV1ResponseSchema.safeParse(notReceiving).success).toBe(false);
    for (const summary of [
      { kind: "business", position: position("89.2100", "892100.00") },
      { kind: "national", position: position("89.5000", "895000.00") },
      { kind: "none", reason: "no-pass" },
      { kind: "none", reason: "not-offered" },
    ]) {
      expect(myNoticeValuesV1ResponseSchema.safeParse({ ...response, rows: [{ ...response.rows[0]!, summary }] }).success).toBe(true);
    }
  });

  test("이용권이 없는 응답은 값 칸에 금액·비율 자리가 없다", () => {
    const noPass = {
      ...response,
      rows: [{
        auctionId: "8001",
        national: { state: "no-pass" },
        businesses: [{ businessId: "3", cell: { state: "no-pass" } }],
        summary: { kind: "none", reason: "no-pass" },
      }],
    };
    expect(myNoticeValuesV1ResponseSchema.parse(noPass)).toEqual(noPass);
    // no-pass 칸에 값을 함께 실으면 strict schema가 거부한다 — 서버가 흐리는 값을 싣지 않는다(ADR 0089 결정 7).
    expect(myNoticeValuesV1ResponseSchema.safeParse({
      ...noPass,
      rows: [{ ...noPass.rows[0]!, national: { state: "no-pass", position: position("89.5000", "895000.00") } }],
    }).success).toBe(false);
  });
});

describe("최근 넣은 지역 operation 계약(#1246)", () => {
  test("공개 registry가 한 번만 갖고 list 등급이며 사업장 조건은 opt-in이다", () => {
    const recent = myRecentBidAreasV1Operations.listMyRecentBidAreas;
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "listMyRecentBidAreas")).toHaveLength(1);
    expect(operationBudgets.listMyRecentBidAreas?.tier).toBe("list");
    expect(myRecentBidAreasQuerySchema.parse({ businessId: "3" })).toMatchObject({ businessId: ["3"] });
    expect(recent.buildPath({ path: undefined, query: {} })).toBe("/api/v1/me/recent-bid-areas");
  });

  test("지역은 여섯까지이고 서로 다른 공고 수와 두 mart build 계보를 싣는다", () => {
    const lineage = {
      buildId: "61",
      sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f",
      calcVersion: "mart-r13",
      computedAt: "2026-12-23T00:10:00Z",
      coverage: "complete",
      regionScheme: "eat:eligibility-area",
    };
    const area = { codeValueId: "7001", code: "15653", scheme: "eat:eligibility-area", label: "김해시" };
    const body = {
      areas: [{ area, count: 129 }],
      window: { openedFrom: "2026-09-24T03:00:00Z", openedBefore: "2026-12-23T03:00:00Z" },
      businesses: [{ businessId: "3", linked: true }],
      meta: {
        asOf: "2026-12-23T03:00:00Z",
        calculationVersion: "recent-areas-1",
        firmRoundBuild: lineage,
        eligibilityRoundBuild: lineage,
      },
    };
    expect(myRecentBidAreasV1ResponseSchema.parse(body)).toEqual(body);
    expect(myRecentBidAreasV1ResponseSchema.safeParse({ ...body, areas: Array.from({ length: 7 }, () => ({ area, count: 1 })) }).success).toBe(false);
  });
});
