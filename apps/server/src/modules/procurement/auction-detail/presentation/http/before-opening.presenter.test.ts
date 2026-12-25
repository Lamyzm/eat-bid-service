import { describe, expect, test } from "bun:test";
import { myAuctionV1Operations } from "@eatbid/contracts";
import { baseRelativeBidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { toMyAuctionOutcomeResponse } from "../../../presentation/http/auction-detail.presenter";
import type { BeforeOpeningRecord } from "../../application/before-opening-values";

const schema = myAuctionV1Operations.getMyAuctionOutcome.successResponses[200].schema;
const asOf = Temporal.Instant.from("2026-11-30T10:00:00Z");
const position = { amount: krw(canonicalDecimal("882000.00", 2)), baseRelativeRate: baseRelativeBidRate(canonicalDecimal("88.2000", 4)) };

const beforeOpening: BeforeOpeningRecord = {
  calculationVersion: "before-opening-1",
  rows: [
    {
      registeredBusinessId: 1n,
      bid: { rate: baseRelativeBidRate(canonicalDecimal("88.1000", 4)), amount: krw(canonicalDecimal("881000.00", 2)) },
      eatbid: { kind: "value", modelId: "national", position, nationalReason: { kind: "few-bids", bidCount: 3 }, basis: "live" },
    },
    { registeredBusinessId: 2n, bid: null, eatbid: { kind: "value", modelId: "national", position, nationalReason: { kind: "first-item" }, basis: "at-close" } },
    { registeredBusinessId: 3n, bid: null, eatbid: { kind: "value", modelId: "v6", position, nationalReason: null, basis: "served-before-close" } },
    { registeredBusinessId: 4n, bid: null, eatbid: { kind: "floor-rate-excluded" } },
  ],
};

describe("공고 상세 개찰 전 칸 응답 presenter(#1245)", () => {
  test("개찰 전 칸은 사업장마다 넣은 금액·방식·출처·물러선 까닭을 wire로 옮기고 계약을 통과한다", () => {
    const response = toMyAuctionOutcomeResponse({ state: "not-opened", asOf, rosterExpectedAt: null, beforeOpening }, false);
    expect(response).toMatchObject({
      state: "not-opened",
      rosterExpectedAt: null,
      beforeOpening: {
        calculationVersion: "before-opening-1",
        rows: [
          {
            businessId: "1",
            bid: { rate: { value: "88.1000" }, amount: { amount: "881000.00", currency: "KRW" } },
            eatbid: { state: "value", modelId: "national", basis: "live", nationalReason: { reason: "few-bids", bidCount: 3 } },
          },
          { businessId: "2", bid: null, eatbid: { basis: "at-close", nationalReason: { reason: "first-item" } } },
          { businessId: "3", eatbid: { modelId: "v6", basis: "served-before-close", nationalReason: null, position: { baseRelativeRate: { value: "88.2000" } } } },
          { businessId: "4", eatbid: { state: "floor-rate-excluded" } },
        ],
      },
    });
    expect(schema.safeParse(response).success).toBe(true);
  });

  test("묻지 않은 응답에는 개찰 전 칸과 명단 공개 경계 key가 없고, 명단 대기에는 물었을 때만 칸이 실린다", () => {
    expect(toMyAuctionOutcomeResponse({ state: "not-opened", asOf }, false)).toEqual({ state: "not-opened", asOf: "2026-11-30T10:00:00Z" });
    const pending = {
      state: "roster-pending" as const,
      asOf,
      openedAt: Temporal.Instant.from("2026-12-01T05:00:00Z"),
      rosterExpectedAt: Temporal.Instant.from("2026-12-01T05:20:00Z"),
      businessIds: [1n],
    };
    expect(toMyAuctionOutcomeResponse(pending, false)).not.toHaveProperty("beforeOpening");
    const asked = toMyAuctionOutcomeResponse({ ...pending, beforeOpening }, false);
    expect(asked).toHaveProperty("beforeOpening.rows.length", 4);
    expect(schema.safeParse(asked).success).toBe(true);
  });

  test("받아야 정해지는 값과 받은 값은 물은 화면에만 그 말로 내고, 묻지 않은 옛 화면에는 옛 상태로 낸다", () => {
    const receiving: BeforeOpeningRecord = {
      calculationVersion: "before-opening-1",
      rows: [
        { registeredBusinessId: 1n, bid: null, eatbid: { kind: "not-received" } },
        { registeredBusinessId: 2n, bid: null, eatbid: { kind: "value", modelId: "received", position, nationalReason: null, basis: "live" } },
      ],
    };
    const record = { state: "not-opened" as const, asOf, rosterExpectedAt: null, beforeOpening: receiving };
    const [asked, old] = [true, false].map((shows) => toMyAuctionOutcomeResponse(record, shows));
    expect(asked).toMatchObject({ beforeOpening: { rows: [{ eatbid: { state: "not-received" } }, { eatbid: { state: "value", modelId: "received" } }] } });
    expect(old).toMatchObject({ beforeOpening: { rows: [{ eatbid: { state: "not-computed" } }, { eatbid: { state: "value", modelId: "k2" } }] } });
    for (const response of [asked, old]) expect(schema.safeParse(response).success).toBe(true);
  });
});
