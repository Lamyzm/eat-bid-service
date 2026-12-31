import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operationBudgets } from "../../../operations/operation-budgets";
import { myEnteredAuctionsQuerySchema, myEnteredAuctionsV1Operations } from "./entered-auctions.operations";
import { maxEnteredAuctions, myEnteredAuctionsV1ResponseSchema } from "./entered-auctions.response";

describe("개찰 전 넣은 공고 operation 계약(#1334)", () => {
  test("공개 registry가 한 번만 갖고 list 등급이며 사업장 조건은 opt-in이다", () => {
    const entered = myEnteredAuctionsV1Operations.listMyEnteredAuctions;
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "listMyEnteredAuctions")).toHaveLength(1);
    expect(operationBudgets.listMyEnteredAuctions?.tier).toBe("list");
    expect(myEnteredAuctionsQuerySchema.parse({ businessId: "3" })).toMatchObject({ businessId: ["3"] });
    expect(entered.buildPath({ path: undefined, query: {} })).toBe("/api/v1/me/entered-auctions");
  });

  test("공고마다 넣은 사업장이 하나 이상이고 넣지 않았다는 말은 실을 자리가 없다", () => {
    const row = { auctionId: "8101", businessIds: ["3", "5"], observedAt: "2026-12-24T01:20:00Z" };
    const body = { auctions: [row], truncated: false, meta: { asOf: "2026-12-24T02:00:00Z" } };
    expect(myEnteredAuctionsV1ResponseSchema.parse(body)).toEqual(body);
    expect(myEnteredAuctionsV1ResponseSchema.safeParse({ ...body, auctions: [{ ...row, businessIds: [] }] }).success).toBe(false);
    expect(myEnteredAuctionsV1ResponseSchema.safeParse({ ...body, auctions: [{ ...row, entered: false }] }).success).toBe(false);
    expect(myEnteredAuctionsV1ResponseSchema.safeParse({
      ...body,
      auctions: Array.from({ length: maxEnteredAuctions + 1 }, (_, index) => ({ ...row, auctionId: String(index + 1) })),
    }).success).toBe(false);
  });

  test("넣은 금액은 include=amounts로만 묻고 사업장마다 금액과 기초금액 대비 %를 담는다", () => {
    expect(myEnteredAuctionsQuerySchema.parse({ include: "amounts" })).toMatchObject({ include: ["amounts"] });
    expect(myEnteredAuctionsQuerySchema.safeParse({ include: "values" }).success).toBe(false);
    const amounts = [
      { businessId: "3", amount: { amount: "908390.00", currency: "KRW" }, rate: { value: "90.8390", unit: "percentage-points" } },
      // 기초금액을 아직 관측하지 못한 공고다. 금액은 관측 그대로 남는다.
      { businessId: "5", amount: { amount: "905000.00", currency: "KRW" }, rate: null },
    ];
    const row = { auctionId: "8101", businessIds: ["3", "5"], observedAt: "2026-12-24T01:20:00Z", amounts };
    const body = { auctions: [row], truncated: false, meta: { asOf: "2026-12-24T02:00:00Z" } };
    expect(myEnteredAuctionsV1ResponseSchema.parse(body)).toEqual(body);
    expect(myEnteredAuctionsV1ResponseSchema.safeParse({ ...body, auctions: [{ ...row, amounts: [] }] }).success).toBe(false);
  });
});
