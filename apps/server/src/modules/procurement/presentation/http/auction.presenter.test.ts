import { describe, expect, test } from "bun:test";
import { auctionV1ResponseSchema } from "@eatbid/contracts";
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";
import type { AuctionRecord } from "../../application/auction-reader";
import { auctionId } from "../../domain/auction-id";
import { toAuctionResponse } from "./auction.presenter";

const auction: AuctionRecord = {
  auctionId: auctionId(9_007_199_254_740_993n),
  revisionId: 9_007_199_254_740_995n,
  title: "Fresh produce supply",
  status: "OPEN",
  displayBidNumber: null,
  announcedAt: Temporal.Instant.from("2026-08-30T00:00:00.123456789Z"),
  deadlineAt: null,
  openedAt: null,
  baseAmount: krw(canonicalDecimal("1234567890.50", 2)),
  plannedAmount: null,
  organization: { organizationId: 7n, name: "서울특별시교육청", type: "education-office" },
  terms: {
    floorRate: bidRate(canonicalDecimal("90.000", 3)),
    awardMethod: { codeValueId: 31n, code: "003", scheme: "eat:award-method", label: "적격심사" },
  },
  location: {
    sido: { codeValueId: 41n, code: "48", scheme: "eat:auction-location-sido", label: "경상남도" },
    sigungu: null,
  },
  classification: { itemLabel: "축산" },
  participation: {
    latest: { bidCount: 4, observedAt: Temporal.Instant.from("2026-09-03T01:30:00Z") },
    dayEarlier: { bidCount: 2, observedAt: Temporal.Instant.from("2026-09-02T01:00:00Z") },
  },
  latestObservation: { state: "reflected" },
  provenance: {
    sourceSystem: "eat",
    externalBidId: "external-opaque-id",
    observationId: 9_007_199_254_740_997n,
    normalizedRecordId: 9_007_199_254_740_999n,
    contentSha256: "a".repeat(64),
  },
};

describe("공고 조회 presenter", () => {
  test("bigint·Temporal·Money를 중첩 V1 응답으로 무손실 encode한다", () => {
    const response = toAuctionResponse(auction);
    expect(auctionV1ResponseSchema.parse(response)).toEqual(response);
    expect(response).toEqual({
      identity: {
        auctionId: "9007199254740993",
        revisionId: "9007199254740995",
        externalBidId: "external-opaque-id",
        displayBidNumber: null,
        title: "Fresh produce supply",
        status: "OPEN",
      },
      organization: { organizationId: "7", name: "서울특별시교육청", type: "education-office" },
      schedule: {
        announcedAt: "2026-08-30T00:00:00.123456789Z",
        deadlineAt: null,
        openedAt: null,
      },
      pricing: {
        baseAmount: { amount: "1234567890.50", currency: "KRW" },
        plannedAmount: null,
      },
      provenance: {
        sourceSystem: "eat",
        observationId: "9007199254740997",
        normalizedRecordId: "9007199254740999",
        contentSha256: "a".repeat(64),
      },
      // 코드 참조의 숫자 id도 bigint라 십진 문자열로만 나간다. 하한율은 사정률 축의 wire 봉투를 쓴다.
      terms: {
        floorRate: { value: "90.000", unit: "percentage-points" },
        awardMethod: { codeValueId: "31", code: "003", scheme: "eat:award-method", label: "적격심사" },
      },
      location: {
        sido: { codeValueId: "41", code: "48", scheme: "eat:auction-location-sido", label: "경상남도" },
        sigungu: null,
      },
      classification: { itemLabel: "축산" },
      // 참여 수는 관측 시각과 짝지어 나간다. 시각 없는 참여 수는 추정으로 읽힌다.
      participation: {
        latest: { bidCount: 4, observedAt: "2026-09-03T01:30:00Z" },
        dayEarlier: { bidCount: 2, observedAt: "2026-09-02T01:00:00Z" },
      },
      latestObservation: { state: "reflected" },
    });
  });

  test("최신 관측이 제외돼 반영되지 않았으면 두 관측 시각을 wire 시각으로 싣는다", () => {
    const response = toAuctionResponse({
      ...auction,
      latestObservation: {
        state: "not-reflected",
        excludedObservedAt: Temporal.Instant.from("2026-09-28T05:10:00Z"),
        reflectedObservedAt: Temporal.Instant.from("2026-09-27T05:10:00Z"),
      },
    });
    expect(auctionV1ResponseSchema.parse(response)).toEqual(response);
    expect(response.latestObservation).toEqual({
      state: "not-reflected",
      excludedObservedAt: "2026-09-28T05:10:00Z",
      reflectedObservedAt: "2026-09-27T05:10:00Z",
    });
    expect(toAuctionResponse({ ...auction, latestObservation: { state: "unknown" } }).latestObservation)
      .toEqual({ state: "unknown" });
  });

  test("관측되지 않은 블록은 빈 값을 지어내지 않고 null 그대로 내보낸다", () => {
    const response = toAuctionResponse({
      ...auction,
      organization: null,
      terms: null,
      location: null,
      classification: null,
      participation: null,
    });
    expect(auctionV1ResponseSchema.parse(response)).toEqual(response);
    expect(response).toMatchObject({ organization: null, terms: null, location: null, classification: null, participation: null });
  });

  test("재공고는 물었을 때만 싣는다 — 묻지 않으면 key가 없고, 없으면 null, 있으면 회차 id와 공고번호다(#1245)", () => {
    expect(toAuctionResponse(auction)).not.toHaveProperty("rebid");
    expect(toAuctionResponse(auction, { rebid: null }).rebid).toBeNull();
    const response = toAuctionResponse(auction, {
      rebid: { auctionAttemptId: 9_007_199_254_741_001n, displayBidNo: "R26BK01234567-01" },
    });
    expect(response.rebid).toEqual({ auctionId: "9007199254741001", displayBidNo: "R26BK01234567-01" });
    expect(auctionV1ResponseSchema.safeParse(response).success).toBe(true);
  });

  test("읽어 낸 품목은 물었을 때만 싣고, 재공고와 따로 묻는다(ADR 0138)", () => {
    const itemReading = {
      state: "read",
      source: "title",
      wordsVersion: "item-words-1",
      items: [{ item: "농산물", certainty: "named", word: "농산물" }],
    } as const;
    expect(toAuctionResponse(auction)).not.toHaveProperty("itemReading");
    for (const empty of [{ state: "none", wordsVersion: "item-words-1" }, { state: "not-read" }] as const) {
      const answered = toAuctionResponse(auction, { itemReading: empty });
      expect(answered.itemReading).toEqual(empty);
      expect(auctionV1ResponseSchema.safeParse(answered).success).toBe(true);
    }
    const response = toAuctionResponse(auction, { itemReading });
    expect(response.itemReading).toEqual({ ...itemReading, items: [...itemReading.items] });
    expect(response).not.toHaveProperty("rebid");
    expect(auctionV1ResponseSchema.safeParse(response).success).toBe(true);
  });
});
