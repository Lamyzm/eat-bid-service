import { describe, expect, test } from "bun:test";
import { businessBidValueV1ResponseSchema } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { BusinessValueRecord } from "../../application/decide-business-value";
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
const valued = (value: BusinessValueRecord) => ({ state: "valued" as const, auction, value });
const legacy = (value: BusinessValueRecord) =>
  businessBidValueV1ResponseSchema.parse(toBusinessBidValueResponse(valued(value), { businessValue: false, auctionContext: false }));

describe("사업장 하나·eaT 공고 하나 값 presenter", () => {
  test("값 칸을 요청하면 넣을 공고와 같은 칸을 그대로 싣는다", () => {
    const body = toBusinessBidValueResponse(valued({ kind: "value", method: "national-rule", position, source: { kind: "rule" } }), { businessValue: true, auctionContext: false });
    expect(businessBidValueV1ResponseSchema.parse(body)).toMatchObject({
      state: "valued",
      value: { state: "value", method: "national-rule", position: { baseRelativeRate: { value: "89.2170" } } },
    });
    expect(toBusinessBidValueResponse(valued({ kind: "no-pass" }), { businessValue: true, auctionContext: false })).toMatchObject({ value: { state: "no-pass" } });
  });

  test("값 칸을 모르는 옛 확장에는 같은 판정을 옛 갈래로 옮기고 방법을 거짓으로 적지 않는다", () => {
    expect(legacy({ kind: "no-pass" }).state).toBe("business-not-enabled");
    expect(legacy({ kind: "not-computed" })).toMatchObject({ state: "evaluated", value: null });
    // 전국 규칙은 옛 학습 칸에 말할 자리가 없어 값 없음이다.
    expect(legacy({ kind: "value", method: "national-rule", position, source: { kind: "rule" } })).toMatchObject({ state: "evaluated", value: null });
  });

  test("번호표로 받은 K2 값은 옛 확장(0.1.134까지)에도 새 확장과 같은 금액으로 주고, 다른 방법으로 받은 값은 값 없음이다", () => {
    const assigned = (method: "learned" | "national-rule", methodVersion: string): BusinessValueRecord =>
      ({ kind: "value", method, position, source: { kind: "assigned", methodVersion, entry: null } });
    const ticket = assigned("learned", "0123456789ab+split-2");
    const learnedCell = { state: "learned", version: "0123456789ab", position: { amount: { amount: "8921700.00" }, baseRelativeRate: { value: "89.2170" } } };
    expect(legacy(ticket)).toMatchObject({ state: "evaluated", value: learnedCell });
    expect(businessBidValueV1ResponseSchema.parse(toBusinessBidValueResponse(valued(ticket), { businessValue: true, auctionContext: false })))
      .toMatchObject({ state: "valued", value: { state: "value", method: "learned", position: learnedCell.position } });
    // 스위치를 켜기 전에 본 K2 값도 같은 칸에 싣는다. 장부 줄은 이 칸에 쓰지 않는다.
    expect(legacy({ kind: "value", method: "learned", position, source: { kind: "unassigned", methodVersion: "0123456789ab", entry: null as never } }))
      .toMatchObject({ state: "evaluated", value: learnedCell });
    expect(legacy(assigned("national-rule", "national-rule-1+split-2"))).toMatchObject({ state: "evaluated", value: null });
  });

  test("공고명은 auction-context를 요청할 때만 공고 머리에 싣는다(#982)", () => {
    const value: BusinessValueRecord = { kind: "not-computed" };
    const plain = toBusinessBidValueResponse(valued(value), { businessValue: true, auctionContext: false });
    const context = toBusinessBidValueResponse(valued(value), { businessValue: true, auctionContext: true });
    expect(plain.state !== "auction-not-found" && "title" in plain.auction).toBe(false);
    expect(businessBidValueV1ResponseSchema.parse(context)).toMatchObject({ auction: { title: "2027년 1월 육류 구매" } });
  });
});
