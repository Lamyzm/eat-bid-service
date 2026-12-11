import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw, observedBidRate, Temporal } from "@eatbid/domain";

import type { AuctionRosterRecord } from "../../application/auction-roster-reader";
import type { FirmNameState, FirmNameView } from "../../application/firm-name-disclosure";
import { auctionId } from "../../domain/auction-id";
import { toAuctionRosterResponse } from "./auction-roster.presenter";
import { ledgerWinnerWire } from "./auction-ledger.presenter";

const view = (states: Record<string, FirmNameState>, includeState: boolean): FirmNameView => ({
  disclosure: { stateOf: (id) => id === null ? "shown" : states[id.toString()] ?? "shown" },
  includeState,
});

const supplierRow = (supplierPartyId: bigint, name: string) => ({
  submissionId: supplierPartyId * 10n, rosterOrdinal: Number(supplierPartyId), supplierPartyId,
  sourceSupplierAccountId: supplierPartyId * 100n, supplierName: name,
  amount: krw(canonicalDecimal("1000.00", 2)), effectiveAmount: null,
  bidRate: observedBidRate(canonicalDecimal("88.123", 3)), rank: null, submittedAt: null,
  sourceStatus: { codeValueId: 5n, code: "005", scheme: "eat:bid-status", label: "낙찰실패" },
  withdrawal: null,
});

const record: AuctionRosterRecord = {
  auctionId: auctionId(1n), revisionId: 2n,
  rows: [supplierRow(3n, "닫힌 업체"), supplierRow(4n, "남의 업체"), supplierRow(5n, "보이는 업체")],
  sourceRosterSize: 3, observedAt: Temporal.Instant.from("2026-12-01T00:00:00Z"),
  provenance: { sourceSystem: "eat", observationId: 6n, normalizedRecordId: 7n, contentSha256: "a".repeat(64) },
  award: null,
};

describe("다른 업체 이름 가리기 응답 꼴", () => {
  test("가린 업체는 이름·업체 ID·eaT 계정 번호를 함께 비우고 투찰 사실은 남긴다", () => {
    const response = toAuctionRosterResponse(record, view({ "3": "withheld", "4": "no-pass" }, false));
    expect(response.rows.map((row) => row.supplier)).toEqual([
      { supplierPartyId: null, sourceSupplierAccountId: null, name: null },
      { supplierPartyId: null, sourceSupplierAccountId: null, name: null },
      { supplierPartyId: "5", sourceSupplierAccountId: "500", name: "보이는 업체" },
    ]);
    expect(response.rows[0]?.bidRate).toEqual({ value: "88.123", unit: "percentage-points" });
  });

  test("상태 칸은 name-state를 물었을 때만 싣는다", () => {
    const response = toAuctionRosterResponse(record, view({ "3": "withheld", "4": "no-pass" }, true));
    expect(response.rows.map((row) => row.supplier.nameState)).toEqual(["withheld", "no-pass", "shown"]);
  });

  test("장부 낙찰 업체는 이름만 비우고, 묻지 않은 칸과 낙찰 없음은 그대로 둔다", () => {
    const states = view({ "3": "withheld" }, true);
    expect(ledgerWinnerWire({ supplierPartyId: 3n, label: "닫힌 업체" }, states)).toEqual({ winner: { name: null, nameState: "withheld" } });
    expect(ledgerWinnerWire({ supplierPartyId: 5n, label: "보이는 업체" }, states)).toEqual({ winner: { name: "보이는 업체", nameState: "shown" } });
    expect(ledgerWinnerWire(null, states)).toEqual({ winner: null });
    expect(ledgerWinnerWire(undefined, states)).toEqual({});
  });
});
