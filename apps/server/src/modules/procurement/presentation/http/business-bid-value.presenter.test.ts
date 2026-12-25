import { describe, expect, test } from "bun:test";
import { businessBidValueV1ResponseSchema } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { OpenedValueRecord } from "../../application/decide-business-value";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { toBusinessBidValueResponse } from "./business-bid-value.presenter";

const auction = {
  auctionAttemptId: 1n,
  organization: { organizationId: 1n, label: "김해수남고등학교", type: "school" },
  displayBidNo: "E261204-702470-0",
  title: "2027년 1월 육류 구매",
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  closesAt: Temporal.Instant.from("2026-12-09T01:00:00Z"),
} as unknown as OpenAuctionRecord;
const position = { amount: krw(canonicalDecimal("8921700.00", 2)), baseRelativeRate: baseRelativeBidRate(canonicalDecimal("89.2170", 4)) };
const valued = (value: OpenedValueRecord) => ({ state: "valued" as const, auction, value });
const NONE = { businessValue: false, auctionContext: false, notReceived: false };
const legacy = (value: OpenedValueRecord) =>
  businessBidValueV1ResponseSchema.parse(toBusinessBidValueResponse(valued(value), NONE));

describe("사업장 하나·eaT 공고 하나 값 presenter", () => {
  test("값 칸을 요청하면 넣을 공고와 같은 칸을 그대로 싣는다", () => {
    const body = toBusinessBidValueResponse(valued({ kind: "value", method: "national-rule", position, source: { kind: "rule" } }), { ...NONE, businessValue: true });
    expect(businessBidValueV1ResponseSchema.parse(body)).toMatchObject({
      state: "valued",
      value: { state: "value", method: "national-rule", position: { baseRelativeRate: { value: "89.2170" } } },
    });
    expect(toBusinessBidValueResponse(valued({ kind: "no-pass" }), { ...NONE, businessValue: true })).toMatchObject({ value: { state: "no-pass" } });
  });

  test("값 칸을 모르는 옛 확장에는 같은 판정을 옛 갈래로 옮기고 방법을 거짓으로 적지 않는다", () => {
    expect(legacy({ kind: "no-pass" }).state).toBe("business-not-enabled");
    expect(legacy({ kind: "not-computed" })).toMatchObject({ state: "evaluated", value: null });
    // 전국 규칙은 옛 학습 칸에 말할 자리가 없어 값 없음이다.
    expect(legacy({ kind: "value", method: "national-rule", position, source: { kind: "rule" } })).toMatchObject({ state: "evaluated", value: null });
  });

  test("공고명은 auction-context를 요청할 때만 공고 머리에 싣는다(#982)", () => {
    const value: OpenedValueRecord = { kind: "not-computed" };
    const plain = toBusinessBidValueResponse(valued(value), { ...NONE, businessValue: true });
    const context = toBusinessBidValueResponse(valued(value), { ...NONE, businessValue: true, auctionContext: true });
    expect(plain.state !== "auction-not-found" && "title" in plain.auction).toBe(false);
    expect(businessBidValueV1ResponseSchema.parse(context)).toMatchObject({ auction: { title: "2027년 1월 육류 구매" } });
  });

  test("받아야 정해지는 값은 물은 확장에만 not-received로 내고, 묻지 않은 확장에는 not-computed로 낸다", () => {
    const wire = (include: Partial<typeof NONE>) =>
      businessBidValueV1ResponseSchema.parse(toBusinessBidValueResponse(valued({ kind: "not-received" }), { ...NONE, ...include }));
    expect(wire({ businessValue: true, notReceived: true })).toMatchObject({ state: "valued", value: { state: "not-received" } });
    expect(wire({ businessValue: true })).toMatchObject({ state: "valued", value: { state: "not-computed" } });
    expect(wire({})).toMatchObject({ state: "evaluated", value: null });
  });
});
