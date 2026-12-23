import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myAuctionModelValuesQuerySchema, myAuctionModelValuesV1Operations } from "./auction-model-values.operations";
import {
  maxMyAuctionModelValueAuctions,
  maxMyAuctionModelValueBusinesses,
  myAuctionModelValuesV1ResponseSchema,
} from "./auction-model-values.response";

const operation = myAuctionModelValuesV1Operations.getMyAuctionModelValues;

const rate = (value: string) => ({ value, unit: "percentage-points" as const });

const response = {
  asOf: "2026-12-20T03:00:00Z",
  calculationVersion: "auction-ledger-4",
  modelIds: ["k2", "v6", "b0", "national"],
  basis: {
    roundSummaryBuildId: "40",
    replayBuild: { buildId: "5441", computedAt: "2026-12-20T02:55:00Z" },
    replayScope: "entered-rounds",
    selectionRuleVersion: "sel-2026-12-16",
    nationalRuleVersion: "2026-10-10",
  },
  businesses: [
    {
      businessId: "101",
      linked: true,
      selections: [
        { month: "2026-11", modelId: "k2", reason: "few-records" },
        { month: "2026-12", modelId: "v6", reason: "leader" },
      ],
      replayedAuctions: 1,
      rows: [
        {
          auctionId: "7",
          openedMonth: "2026-11",
          replay: {
            state: "value",
            value: { rate: rate("89.4330"), amount: { amount: "447165.00", currency: "KRW" } },
            modelId: "k2",
            won: false,
            inSample: false,
          },
          models: [
            { modelId: "k2", state: "value", rate: rate("89.4330"), inSample: false, won: true, belowFloor: false },
            { modelId: "v6", state: "none", reason: "not-computed" },
            { modelId: "b0", state: "value", rate: rate("89.3250"), inSample: false, won: false, belowFloor: false },
            { modelId: "national", state: "value", rate: rate("90.3600"), inSample: false, won: null, belowFloor: null },
          ],
        },
        {
          auctionId: "8",
          openedMonth: null,
          replay: { state: "none", reason: "not-computed" },
          models: [
            { modelId: "k2", state: "none", reason: "not-computed" },
            { modelId: "v6", state: "none", reason: "not-computed" },
            { modelId: "b0", state: "none", reason: "not-computed" },
            { modelId: "national", state: "none", reason: "not-computed" },
          ],
        },
      ],
    },
    { businessId: "102", linked: false, selections: [], replayedAuctions: 0, rows: [] },
  ],
};

describe("방식별 지난 값 query(#1197)", () => {
  test("사업장·공고·방식 id를 받고 한 값도 배열로 펴며 방식은 빼도 된다", () => {
    expect(myAuctionModelValuesQuerySchema.parse({ businessId: "101", auctionId: "7" }))
      .toEqual({ businessId: ["101"], auctionId: ["7"] });
    expect(myAuctionModelValuesQuerySchema.parse({ businessId: ["101", "102"], auctionId: ["7", "8"], modelId: "k2" }))
      .toEqual({ businessId: ["101", "102"], auctionId: ["7", "8"], modelId: ["k2"] });
  });

  test("모르는 방식 id도 형식만 맞으면 받는다 — 모델이 빠져도 옛 화면이 400을 받지 않는다", () => {
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "101", auctionId: "7", modelId: "x9" }).success).toBe(true);
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "101", auctionId: "7", modelId: "K2" }).success).toBe(false);
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "101", auctionId: "7", modelId: "national-rule" }).success).toBe(false);
  });

  test("사업장·공고가 없거나 상한을 넘거나 모르는 query가 있으면 400 감이다", () => {
    expect(myAuctionModelValuesQuerySchema.safeParse({ auctionId: "7" }).success).toBe(false);
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "101" }).success).toBe(false);
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "0", auctionId: "7" }).success).toBe(false);
    const ids = (count: number) => Array.from({ length: count }, (_, index) => String(index + 1));
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: ids(maxMyAuctionModelValueBusinesses + 1), auctionId: "7" }).success)
      .toBe(false);
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "101", auctionId: ids(maxMyAuctionModelValueAuctions + 1) }).success)
      .toBe(false);
    expect(myAuctionModelValuesQuerySchema.safeParse({ businessId: "101", auctionId: "7", include: "replay" }).success).toBe(false);
  });

  test("계정 경로 `/me` 아래의 GET이고 공개 registry에 든다", () => {
    expect(operation.buildPath({ path: undefined, query: { businessId: ["101", "102"], auctionId: ["7"], modelId: ["k2"] } }))
      .toBe("/api/v1/me/auction-model-values?auctionId=7&businessId=101&businessId=102&modelId=k2");
    expect(publicHttpOperationRegistry.some((entry) => entry.operationId === "getMyAuctionModelValues")).toBe(true);
  });
});

describe("방식별 지난 값 응답(#1197)", () => {
  test("사업장마다 공고별 eatbid 추천 값, 방식별 값·드리지 않는 공고·계산 전과 선정·근거를 싣는다", () => {
    expect(myAuctionModelValuesV1ResponseSchema.parse(response)).toEqual(response);
    const unbuilt = { ...response, basis: { ...response.basis, roundSummaryBuildId: null, replayBuild: null } };
    expect(myAuctionModelValuesV1ResponseSchema.parse(unbuilt)).toEqual(unbuilt);
  });

  test("조언 글이나 순위, 업체 식별자, 모르는 근거 범위는 받지 않는다", () => {
    const [business] = response.businesses;
    const withAdvice = { ...response, businesses: [{ ...business!, advice: "K2를 쓰세요" }] };
    expect(myAuctionModelValuesV1ResponseSchema.safeParse(withAdvice).success).toBe(false);
    const withRank = {
      ...response,
      businesses: [{ ...business!, rows: [{ ...business!.rows[0]!, models: [{ modelId: "k2", state: "value", rate: rate("89.4330"), inSample: false, won: true, belowFloor: false, rank: 1 }] }] }],
    };
    expect(myAuctionModelValuesV1ResponseSchema.safeParse(withRank).success).toBe(false);
    expect(myAuctionModelValuesV1ResponseSchema.safeParse({ ...response, businesses: [{ ...business!, supplierPartyId: "7701" }] }).success)
      .toBe(false);
    expect(myAuctionModelValuesV1ResponseSchema.safeParse({ ...response, basis: { ...response.basis, replayScope: "all-rounds" } }).success)
      .toBe(false);
  });
});

describe("방식별 지난 값 재생 결과 opt-in(#1241)", () => {
  test("재생 결과는 include=replay-outcome으로만 부르고 모르는 덧붙임은 400 대상이다", () => {
    expect(myAuctionModelValuesV1Operations.getMyAuctionModelValues.querySchema.parse({ businessId: "3", auctionId: "7", include: "replay-outcome" }))
      .toMatchObject({ include: ["replay-outcome"] });
    expect(myAuctionModelValuesV1Operations.getMyAuctionModelValues.querySchema.safeParse({ businessId: "3", auctionId: "7", include: "rank" }).success).toBe(false);
  });
});
