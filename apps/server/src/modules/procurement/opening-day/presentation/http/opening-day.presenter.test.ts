import { describe, expect, test } from "bun:test";
import { openingDayV1Operations } from "@eatbid/contracts";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { MartBuildLineage } from "../../../application/mart-build-lineage";
import type { OpeningDayAuctionRecord, OpeningDayNoticeRecord, OpeningDayRecord, OpeningDayResultRecord } from "../../application/get-opening-day";
import { openingDayWindow } from "../../application/opening-day-window";
import { submittedAmountDeltas } from "../../application/submitted-amount-deltas";
import { openingDayEntityTag, toOpeningDayResponse } from "./opening-day.presenter";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const sido = { codeValueId: 31n, scheme: "eat:auction-location-sido", code: "01", label: "가온도" };

const notice: OpeningDayNoticeRecord = {
  auctionAttemptId: 9_007_199_254_740_993n,
  auctionRevisionId: 91n,
  scheduledOpeningAt: Temporal.Instant.from("2026-02-24T02:00:00Z"),
  organizationId: 71n,
  organizationLabel: "가온중학교",
  displayBidNo: "20260224001-00",
  title: "3월 식재료 구매",
  itemLabel: "농산물",
  sidoCodeValueId: 31n,
  sigunguCodeValueId: null,
  baseAmount: won("10000000.00"),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
};
const result: OpeningDayResultRecord = {
  plannedAmount: won("9980000.00"),
  floor: { rate: baseRelativeBidRate(canonicalDecimal("89.8200", 4)), amount: won("8982000.00") },
  bidderCount: 3,
  submittedAmountDeltas: submittedAmountDeltas("8970000,20000,55000"),
  belowFloorCount: 1,
};
const awarded = (overrides: Partial<OpeningDayResultRecord> = {}): OpeningDayAuctionRecord => ({
  ...notice,
  state: "awarded",
  result: { ...result, ...overrides },
  award: { supplierPartyId: 7702n, name: "업체 나", submittedAmount: won("8990000.00") },
});

const lineage = (buildId: bigint, computedAt: string): MartBuildLineage => ({
  buildId,
  sourceReleaseId: "00000000-0000-0000-0000-000000000610",
  calcVersion: "org_round_summary:0001",
  computedAt: Temporal.Instant.from(computedAt),
  coverage: null,
  regionScheme: "eat:auction-location-sigungu",
});

const record = (overrides: Partial<OpeningDayRecord> = {}): OpeningDayRecord => ({
  asOf: Temporal.Instant.from("2026-03-01T00:00:00Z"),
  calculationVersion: "opening-day-1",
  day: openingDayWindow("2026-02-24").day,
  sidoCodeValueId: null,
  lineage: null,
  sidos: [{ sido, shapeKeys: ["gyeonggi"], count: 1 }],
  unknownRegionCount: 0,
  regions: [sido],
  auctions: [awarded()],
  ...overrides,
});

describe("개찰 하루 응답 옮기기", () => {
  test("상태 다섯이 모두 공개 계약을 통과하고, 공개 전 공고에는 결과 칸이 없다", () => {
    const response = toOpeningDayResponse(record({
      auctions: [
        awarded(),
        { ...notice, state: "failed", result: { ...result, plannedAmount: null, floor: null, bidderCount: null, belowFloorCount: null } },
        { ...notice, state: "unknown", result },
        { ...notice, state: "roster-pending" },
        { ...notice, state: "scheduled" },
      ],
    }));
    const parsed = openingDayV1Operations.getOpeningDay.successResponses[200].schema.parse(response);
    expect(parsed).toEqual(response);
    expect(response.auctions.map((auction) => auction.state)).toEqual(["awarded", "failed", "unknown", "roster-pending", "scheduled"]);
    expect(response.auctions[0]).toMatchObject({
      auctionId: "9007199254740993",
      submittedAmountDeltas: "8970000,20000,55000",
      award: { supplierPartyId: "7702", name: "업체 나", submittedAmount: { amount: "8990000.00", currency: "KRW" } },
    });
    for (const auction of response.auctions.slice(3)) {
      for (const key of ["plannedAmount", "floor", "bidderCount", "submittedAmountDeltas", "belowFloorCount", "award"]) expect(auction).not.toHaveProperty(key);
    }
  });
});

describe("개찰 하루 ETag", () => {
  const tag = (overrides: Partial<OpeningDayRecord> = {}) => openingDayEntityTag(toOpeningDayResponse(record(overrides)));

  test("산출 시각과 회차 요약 build만 바뀌면 같다", () => {
    expect(tag({ asOf: Temporal.Instant.from("2026-03-02T00:00:00Z"), lineage: lineage(610n, "2026-03-02T00:00:00Z") })).toBe(tag());
  });

  test("금액 하나, 계산 판, 고른 시도가 바뀌면 달라진다", () => {
    const changed = [
      tag({ auctions: [awarded({ submittedAmountDeltas: submittedAmountDeltas("8970000,20000,55001") })] }),
      tag({ calculationVersion: "opening-day-2" }),
      tag({ sidoCodeValueId: 31n }),
    ];
    expect(new Set([tag(), ...changed]).size).toBe(4);
  });
});
