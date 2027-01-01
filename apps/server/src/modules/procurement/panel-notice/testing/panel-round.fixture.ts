/** @module 책임: 패널 공고 기록 시험이 함께 쓰는 회차 사실과 명단 줄의 기본값을 소유한다. 하한 90%, 기초금액과 예정가격이 같은 1,000,000원이다. */
import { bidRate, canonicalDecimal, krw, observedBidRate, Temporal } from "@eatbid/domain";

import { belowFloorAmount } from "../../application/auction-ledger-row";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { RosterSubmissionRecord } from "../../application/auction-roster-reader";
import type { OpenedRoster } from "../application/opened-roster";

export const won = (amount: string) => krw(canonicalDecimal(amount, 2));
export const FLOOR_90 = bidRate(canonicalDecimal("90.000", 3));
export const MILLION = won("1000000.00");

export function panelRound(overrides: Partial<AuctionLedgerFactRecord> = {}): AuctionLedgerFactRecord {
  return {
    auctionAttemptId: 900n,
    supplierPartyId: 1n,
    openedAt: Temporal.Instant.from("2026-11-05T05:00:00Z"),
    organizationId: 41n,
    organizationLabel: "가온중학교",
    displayBidNo: null,
    title: "농산물 구매",
    baseAmount: MILLION,
    plannedAmount: MILLION,
    floorRate: FLOOR_90,
    rosterObserved: true,
    bidderCount: 3,
    lowestValidRate: observedBidRate("90.002"),
    lowestValidAmount: null,
    ownBidCount: 0,
    ownLowestRate: null,
    ownLowestAmount: null,
    ownLowestValidRate: null,
    validSupplierCount: 2,
    soloBid: "not-allowed",
    awardDecision: null,
    winnerParty: { supplierPartyId: 7701n, label: "라마식품" },
    ...overrides,
  };
}

/** 줄마다 다른 명단 순번이다. 하한미달 판정이 이 순번으로 줄을 찾는다. */
let rosterOrdinal = 1;

export function rosterRow(supplierPartyId: bigint, amount: string | null, rate: string, supplierName: string | null = null): RosterSubmissionRecord {
  return {
    rosterOrdinal: rosterOrdinal++, supplierPartyId, supplierName, effectiveAmount: amount === null ? null : won(amount), bidRate: observedBidRate(rate),
  } as unknown as RosterSubmissionRecord;
}

export const rosterOf = (rows: readonly RosterSubmissionRecord[], floorFacts: Partial<OpenedRoster["floorFacts"]> = {}): OpenedRoster => {
  const facts = { floorRate: FLOOR_90, baseAmount: MILLION, plannedAmount: MILLION, ...floorFacts };
  return { rows, belowFloor: new Map(rows.map((row) => [row.rosterOrdinal, belowFloorAmount(row.effectiveAmount, facts)])), floorFacts: facts };
};
