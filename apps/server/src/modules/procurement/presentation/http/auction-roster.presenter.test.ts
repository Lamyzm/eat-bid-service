import { describe, expect, test } from "bun:test";
import { auctionRosterV1ResponseSchema } from "@eatbid/contracts";
import { baseRelativeBidRate, canonicalDecimal, krw, observedBidRate, Temporal } from "@eatbid/domain";
import type { AuctionRosterRecord } from "../../application/auction-roster-reader";
import { auctionId } from "../../domain/auction-id";
import { toAuctionRosterResponse } from "./auction-roster.presenter";

const record: AuctionRosterRecord = {
  auctionId: auctionId(9_007_199_254_740_993n),
  revisionId: 99n,
  openedAt: Temporal.Instant.from("2026-09-06T16:00:00Z"),
  latestOpenedAt: Temporal.Instant.from("2026-09-06T16:00:00Z"),
  rows: [{
    submissionId: 9_007_199_254_740_994n,
    rosterOrdinal: 0,
    supplierPartyId: 3n,
    sourceSupplierAccountId: 4n,
    supplierName: "검증 업체",
    amount: krw(canonicalDecimal("1000000000000.01", 2)),
    effectiveAmount: null,
    bidRate: observedBidRate(canonicalDecimal("100.001", 3)),
    rank: null,
    submittedAt: Temporal.Instant.from("2026-09-06T17:00:00Z"),
    sourceStatus: { codeValueId: 5n, code: "005", scheme: "eat:bid-status", label: "낙찰실패" },
    withdrawal: null,
    drawNumbers: ["3", "11"],
  }],
  sourceRosterSize: 2,
  observedAt: Temporal.Instant.from("2026-09-06T17:18:17.785575Z"),
  provenance: { sourceSystem: "eat", observationId: 6n, normalizedRecordId: 7n, contentSha256: "a".repeat(64) },
  award: {
    rosterOrdinal: 0,
    amount: krw(canonicalDecimal("1000000000000.01", 2)),
    bidRate: observedBidRate(canonicalDecimal("100.001", 3)),
    secondRate: null,
  },
};

const published = {
  plannedAmount: krw(canonicalDecimal("9980000.00", 2)),
  floor: { rate: baseRelativeBidRate(canonicalDecimal("89.8200", 4)), amount: krw(canonicalDecimal("8982000.00", 2)) },
  belowFloor: new Map([[0, true]]),
};

describe("회차 명단 presenter", () => {
  test("큰 식별자·정확한 금액·관측률을 손실 없이 직렬화하고 명단 수와 원천 명단 크기를 구분한다", () => {
    const response = toAuctionRosterResponse({ roster: record });
    expect(auctionRosterV1ResponseSchema.parse(response)).toEqual(response);
    expect(response).toEqual({
      auctionId: "9007199254740993",
      revisionId: "99",
      state: "observed",
      rows: [{
        submissionId: "9007199254740994",
        rosterOrdinal: 0,
        supplier: { supplierPartyId: "3", sourceSupplierAccountId: "4", name: "검증 업체" },
        sourceCalculatedAmount: { amount: "1000000000000.01", currency: "KRW" },
        submittedAmount: null,
        bidRate: { value: "100.001", unit: "percentage-points" },
        rank: null,
        submittedAt: "2026-09-06T17:00:00Z",
        sourceStatus: { codeValueId: "5", code: "005", scheme: "eat:bid-status", label: "낙찰실패" },
        withdrawal: null,
      }],
      award: {
        rosterOrdinal: 0,
        sourceCalculatedAmount: { amount: "1000000000000.01", currency: "KRW" },
        bidRate: { value: "100.001", unit: "percentage-points" },
        secondRate: null,
      },
      meta: {
        rowCount: 1,
        sourceRosterSize: 2,
        observedAt: "2026-09-06T17:18:17.785575Z",
        provenance: { sourceSystem: "eat", observationId: "6", normalizedRecordId: "7", contentSha256: "a".repeat(64) },
      },
    });
  });

  test("빈 명단은 참여 업체 0명의 확정 사실이 아니라 미관측 상태로 내보낸다", () => {
    const response = toAuctionRosterResponse({ roster: { ...record, rows: [], sourceRosterSize: null, award: null } });
    expect(auctionRosterV1ResponseSchema.parse(response)).toEqual(response);
    expect(response).toMatchObject({ state: "not-observed", rows: [], award: null, meta: { rowCount: 0, sourceRosterSize: null } });
  });

  test("추첨을 물으면 줄의 고른 번호와 후보를 원천 순번·배율 그대로 싣고 모르는 뽑힘은 null로 둔다", () => {
    const response = toAuctionRosterResponse({
      roster: record,
      draw: {
        state: "observed",
        ...published,
        candidates: [
          { sequence: "3", baseRatio: canonicalDecimal("1.003000", 6), amount: krw(canonicalDecimal("10030000.00", 2)), selected: true },
          { sequence: "11", baseRatio: canonicalDecimal("0.971230", 6), amount: krw(canonicalDecimal("9712300.00", 2)), selected: null },
        ],
      },
    });
    expect(auctionRosterV1ResponseSchema.parse(response)).toEqual(response);
    expect(response.rows[0]).toMatchObject({ drawNumbers: ["3", "11"], belowFloor: true });
    expect(response.draw).toEqual({
      state: "observed",
      plannedAmount: { amount: "9980000.00", currency: "KRW" },
      floor: { rate: { value: "89.8200", unit: "percentage-points" }, amount: { amount: "8982000.00", currency: "KRW" } },
      candidates: [
        { sequence: "3", ratio: { value: "1.003000", unit: "ratio" }, amount: { amount: "10030000.00", currency: "KRW" }, selected: true },
        { sequence: "11", ratio: { value: "0.971230", unit: "ratio" }, amount: { amount: "9712300.00", currency: "KRW" }, selected: null },
      ],
    });
  });

  test("명단 공개 전에는 줄의 고른 번호와 하한미달을 null로 비우고, 후보 미관측은 관측한 번호를 숨기지 않는다", () => {
    const pending = toAuctionRosterResponse({ roster: record, draw: { state: "pending" } });
    expect(auctionRosterV1ResponseSchema.parse(pending)).toEqual(pending);
    expect(pending.draw).toEqual({ state: "pending" });
    expect(pending.rows[0]).toMatchObject({ drawNumbers: null, belowFloor: null });
    const unobserved = toAuctionRosterResponse({ roster: record, draw: { state: "not-observed", ...published, floor: null, belowFloor: new Map([[0, null]]) } });
    expect(auctionRosterV1ResponseSchema.parse(unobserved)).toEqual(unobserved);
    expect(unobserved).toMatchObject({ draw: { state: "not-observed" }, rows: [{ drawNumbers: ["3", "11"], belowFloor: null }] });
  });
});
