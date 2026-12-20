import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myAuctionReplayValuesQuerySchema, myAuctionReplayValuesV1Operations } from "./auction-replay-values.operations";
import { maxMyAuctionReplayValueAuctions, myAuctionReplayValuesV1ResponseSchema } from "./auction-replay-values.response";

const operation = myAuctionReplayValuesV1Operations.getMyAuctionReplayValues;

const response = {
  asOf: "2026-12-20T03:00:00Z",
  calculationVersion: "auction-ledger-4",
  businessId: "101",
  basis: { roundSummaryBuildId: "40", replayBuild: { buildId: "5441", computedAt: "2026-12-20T02:55:00Z" } },
  values: [
    {
      auctionId: "7",
      replay: {
        state: "value",
        value: { rate: { value: "89.4330", unit: "percentage-points" }, amount: { amount: "447165.00", currency: "KRW" } },
        modelId: "k2",
        won: false,
        inSample: false,
      },
    },
    { auctionId: "8", replay: { state: "none", reason: "not-offered" } },
    { auctionId: "9", replay: { state: "none", reason: "not-computed" } },
  ],
};

describe("기준 사업장 공고별 재생 값 query(#1175)", () => {
  test("사업장 하나와 공고 id를 받고 공고 한 값도 배열로 편다", () => {
    expect(myAuctionReplayValuesQuerySchema.parse({ businessId: "101", auctionId: "7" })).toEqual({ businessId: "101", auctionId: ["7"] });
    expect(myAuctionReplayValuesQuerySchema.parse({ businessId: "101", auctionId: ["7", "8"] })).toEqual({ businessId: "101", auctionId: ["7", "8"] });
  });

  test("사업장이 없거나 둘이면, 공고가 없거나 상한을 넘으면 400 감이다", () => {
    expect(myAuctionReplayValuesQuerySchema.safeParse({ auctionId: "7" }).success).toBe(false);
    expect(myAuctionReplayValuesQuerySchema.safeParse({ businessId: ["101", "102"], auctionId: "7" }).success).toBe(false);
    expect(myAuctionReplayValuesQuerySchema.safeParse({ businessId: "101" }).success).toBe(false);
    expect(myAuctionReplayValuesQuerySchema.safeParse({ businessId: "101", auctionId: "0" }).success).toBe(false);
    const tooMany = Array.from({ length: maxMyAuctionReplayValueAuctions + 1 }, (_, index) => String(index + 1));
    expect(myAuctionReplayValuesQuerySchema.safeParse({ businessId: "101", auctionId: tooMany }).success).toBe(false);
    expect(myAuctionReplayValuesQuerySchema.safeParse({ businessId: "101", auctionId: "7", include: "replay" }).success).toBe(false);
  });

  test("계정 경로 `/me` 아래의 GET이고 공개 registry에 든다", () => {
    expect(operation.buildPath({ path: undefined, query: { businessId: "101", auctionId: ["7", "8"] } }))
      .toBe("/api/v1/me/auction-replay-values?auctionId=7&auctionId=8&businessId=101");
    expect(publicHttpOperationRegistry.some((entry) => entry.operationId === "getMyAuctionReplayValues")).toBe(true);
  });
});

describe("기준 사업장 공고별 재생 값 응답(#1175)", () => {
  test("값·드리지 않는 공고·계산 전 세 갈래와 근거를 싣는다", () => {
    expect(myAuctionReplayValuesV1ResponseSchema.parse(response)).toEqual(response);
    const unbuilt = { ...response, basis: { roundSummaryBuildId: null, replayBuild: null } };
    expect(myAuctionReplayValuesV1ResponseSchema.parse(unbuilt)).toEqual(unbuilt);
  });

  test("장부 eatbid 칸의 이용권 말(`outside-pass`)이나 모르는 key는 받지 않는다", () => {
    const outsidePass = { ...response, values: [{ auctionId: "7", replay: { state: "none", reason: "outside-pass" } }] };
    expect(myAuctionReplayValuesV1ResponseSchema.safeParse(outsidePass).success).toBe(false);
    expect(myAuctionReplayValuesV1ResponseSchema.safeParse({ ...response, supplierPartyId: "7701" }).success).toBe(false);
    const unknownModel = {
      ...response,
      values: [{ auctionId: "7", replay: { ...response.values[0]!.replay, modelId: "k1" } }],
    };
    expect(myAuctionReplayValuesV1ResponseSchema.safeParse(unknownModel).success).toBe(false);
  });
});
