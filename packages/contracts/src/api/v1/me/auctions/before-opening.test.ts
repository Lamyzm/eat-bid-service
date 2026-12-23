import { describe, expect, test } from "bun:test";

import { auctionV1Operations } from "../../auctions/operations";
import { myAuctionV1Operations } from "./operations";

const outcome = myAuctionV1Operations.getMyAuctionOutcome;
const outcomeSchema = outcome.successResponses[200].schema;
const rate = (value: string) => ({ value, unit: "percentage-points" as const });
const money = (amount: string) => ({ amount, currency: "KRW" as const });

const valueRow = {
  businessId: "1",
  bid: { rate: rate("88.1000"), amount: money("881000.00") },
  eatbid: {
    state: "value",
    modelId: "v6",
    position: { amount: money("882000.00"), baseRelativeRate: rate("88.2000") },
    nationalReason: null,
    basis: "served-before-close",
  },
};

describe("공고 상세 개찰 전 칸 계약(#1245)", () => {
  test("결과 조회는 개찰 전 칸을 opt-in으로 받고 이용권 전 값과 함께 물을 수 있다", () => {
    expect(outcome.querySchema.safeParse({ include: "before-opening" }).success).toBe(true);
    expect(outcome.querySchema.safeParse({ include: ["before-pass", "before-opening"] }).success).toBe(true);
    expect(outcome.querySchema.safeParse({ include: "values" }).success).toBe(false);
  });

  test("개찰 전은 명단 공개 경계와 사업장 줄을, 명단 대기는 사업장 줄을 opt-in으로 싣고 묻지 않은 옛 모양도 통과한다", () => {
    const beforeOpening = { rows: [valueRow, { businessId: "2", bid: null, eatbid: { state: "floor-rate-excluded" } }], calculationVersion: "before-opening-1" };
    expect(outcomeSchema.safeParse({ state: "not-opened", asOf: "2026-11-30T10:00:00Z" }).success).toBe(true);
    expect(outcomeSchema.safeParse({
      state: "not-opened",
      asOf: "2026-11-30T10:00:00Z",
      rosterExpectedAt: null,
      beforeOpening,
    }).success).toBe(true);
    expect(outcomeSchema.safeParse({
      state: "roster-pending",
      asOf: "2026-12-01T05:10:00Z",
      openedAt: "2026-12-01T05:00:00Z",
      rosterExpectedAt: "2026-12-01T05:20:00Z",
      businessIds: ["1", "2"],
      beforeOpening,
    }).success).toBe(true);
  });

  test("eatbid 값은 방식 넷과 출처 셋만 받는다", () => {
    const parse = (eatbid: unknown) => outcomeSchema.safeParse({
      state: "not-opened",
      asOf: "2026-11-30T10:00:00Z",
      beforeOpening: { rows: [{ ...valueRow, eatbid }], calculationVersion: "before-opening-1" },
    }).success;
    expect(parse(valueRow.eatbid)).toBe(true);
    expect(parse({ ...valueRow.eatbid, modelId: "learned" })).toBe(false);
    expect(parse({ ...valueRow.eatbid, basis: "now" })).toBe(false);
    expect(parse({ state: "none" })).toBe(false);
  });

  test("공고 조회는 재공고를 opt-in으로 받고, 묻지 않은 옛 요청도 query 없이 통과한다", () => {
    expect(auctionV1Operations.find.querySchema.safeParse(undefined).success).toBe(true);
    expect(auctionV1Operations.find.querySchema.safeParse({ include: "rebid" }).success).toBe(true);
    expect(auctionV1Operations.find.querySchema.safeParse({ include: "roster" }).success).toBe(false);
    expect(auctionV1Operations.find.buildPath({ path: { auctionId: "9101" }, query: { include: "rebid" } })).toContain("include=rebid");
    // 덧붙임 칸은 여럿을 함께 물을 수 있다. 한 값으로 보내는 옛 web도 같은 배열로 읽는다(ADR 0138).
    expect(auctionV1Operations.find.querySchema.parse({ include: "rebid" })).toEqual({ include: ["rebid"] });
    expect(auctionV1Operations.find.buildPath({ path: { auctionId: "9101" }, query: { include: ["rebid", "item-reading"] } }))
      .toBe("/api/v1/auctions/9101?include=rebid&include=item-reading");
  });
});
