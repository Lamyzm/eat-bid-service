/**
 * 지난 공고의 번호표 값을 시험할 합성 계정이다. 업체 번호가 71이면 사업장 번호는 11, 사업자번호는 9000000071이고, 공고 하나는 기초금액 1,000만 원·하한
 * 90%다. 예정가격과 경쟁은 공고 번호로 정해 다시 돌려도 같다.
 */
import { bidRate, canonicalDecimal, krw, Temporal, type Money } from "@eatbid/domain";

import type { PastAccountFirm } from "../src/modules/procurement/shared/value-split/application/past-rounds";
import type { PastNoticeReader } from "../src/modules/procurement/shared/value-split/application/past-splits";
import { cellValueOf } from "../src/modules/procurement/shared/value-split/application/cell-value";
import type { AuctionSeenLine, StoredTicket } from "../src/modules/procurement/shared/value-split/application/ticket-store";
import type { PastBid, PastNotice } from "../src/modules/procurement/shared/value-split/domain/past-value-split";
import { kstMonth } from "../src/modules/procurement/domain/kst-month";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../src/modules/procurement/domain/market-position-pick";
import { createUnitOfWork } from "../src/platform/database/unit-of-work";

export const PAST_BASE: Money = krw(canonicalDecimal("10000000.00", 2));
export const PAST_WORKSPACE = 4n;
/** 재생 성적이 모든 업체의 모든 공고에 낸 K2 칸이다. */
export const PAST_OWN_CELL = 9985;
export const directSnapshot = createUnitOfWork({ transaction: (work) => work({} as never) });

export const pastNumberOf = (supplierPartyId: bigint) => `90000000${supplierPartyId}`;
export const pastFirms = (parties: readonly bigint[]): readonly PastAccountFirm[] =>
  parties.map((party) => ({ supplierPartyId: party, businessNumbers: [pastNumberOf(party)] }));

/** 첫 칸에서 위로 15칸씩 떨어진 값 스무 개다. */
export const pastListOf = (ownCell = PAST_OWN_CELL): readonly number[] => Array.from({ length: 20 }, (_, index) => ownCell + index * 15);

export const pastBid = (ratio: number, supplierPartyId: bigint | null = null): PastBid =>
  ({ ratio: floorRelativeRatio(canonicalDecimal(ratio.toFixed(FLOOR_RELATIVE_RATIO_SCALE), FLOOR_RELATIVE_RATIO_SCALE)), supplierPartyId });

/** 개찰 전에 받아 둔 번호 한 장이다. */
export function pastTicketOf(auctionAttemptId: bigint, supplierPartyId: bigint, cell: number, sequence: number, overrides: Partial<StoredTicket> = {}): StoredTicket {
  return {
    ticketId: auctionAttemptId * 100n + BigInt(sequence), auctionAttemptId, workspaceId: PAST_WORKSPACE, businessNumber: pastNumberOf(supplierPartyId),
    registeredBusinessId: supplierPartyId - 60n, baseAmount: PAST_BASE, sequence, orderingBidCount: 0, floorRate: bidRate(canonicalDecimal("90.000", 3)), cell,
    amount: krw(canonicalDecimal(`${900 * cell}.00`, 2)), reason: sequence === 1 ? "own" : "next", method: "learned", methodVersion: "0123456789ab+split-3",
    basisPeriod: null, basisObservedThrough: null, basisCount: null, basisSupplierPartyId: supplierPartyId, ...overrides,
  };
}

/** 이 번호를 계정 화면이 보인 줄이다. 업체로 이어진 사업장의 줄이다. */
export function seenLineOf(ticket: StoredTicket, supplierPartyId: bigint | null, workspaceId = PAST_WORKSPACE): AuctionSeenLine & { readonly workspaceId: bigint } {
  return {
    auctionAttemptId: ticket.auctionAttemptId, workspaceId, supplierPartyId, method: ticket.method, methodVersion: ticket.methodVersion,
    baseRelativeRate: cellValueOf(ticket.cell, ticket.baseAmount).rate,
  };
}

export interface PastAuction {
  readonly id: bigint;
  readonly openedAt: Temporal.Instant;
  /** 실제로 넣은 업체다. */
  readonly entered: readonly bigint[];
}

export function pastNoticeOf(auction: PastAuction): PastNotice {
  const seed = Number(auction.id);
  return {
    auctionAttemptId: auction.id,
    baseAmount: PAST_BASE,
    plannedAmount: krw(canonicalDecimal(`${9_850_000 + (seed * 7_919) % 300_000}.00`, 2)),
    enteredParties: [...auction.entered].sort((left, right) => left < right ? -1 : 1),
    bids: [
      ...[0.988, 0.995, 1.001].map((ratio, index) => pastBid(ratio + ((seed * (13 + index * 4)) % 9) / 1000)),
      ...auction.entered.map((party, index) => pastBid(0.997 + index / 1000, party)),
    ].sort((left, right) => left.ratio < right.ratio ? -1 : 1),
  };
}

/** `from`부터 `months`달 동안 달마다 `perMonth`건이다. */
export function pastAuctionsFrom(from: string, months: number, perMonth: number, entered: readonly bigint[]): PastAuction[] {
  return Array.from({ length: months * perMonth }, (_, index) => ({
    id: BigInt(1_000 + index),
    openedAt: Temporal.Instant.from(`${monthText(from, Math.floor(index / perMonth))}-15T02:00:00Z`),
    entered,
  }));
}

function monthText(from: string, offset: number): string {
  return Temporal.PlainYearMonth.from(kstMonth(from)).add({ months: offset }).toString();
}

export class MemoryPastNoticeReader implements PastNoticeReader {
  readonly calls = { notices: 0, lists: 0 };
  /** 재생 작업이 목록을 아직 만들지 않은 업체다. */
  readonly withoutList = new Set<bigint>();

  constructor(readonly auctions: PastAuction[], private readonly ownCell: number = PAST_OWN_CELL) {}

  notices(_snapshot: unknown, query: Parameters<PastNoticeReader["notices"]>[1]): ReturnType<PastNoticeReader["notices"]> {
    this.calls.notices += 1;
    const asked = new Set(query.auctionAttemptIds);
    const mine = (party: bigint | null) => party !== null && query.supplierPartyIds.includes(party);
    return Promise.resolve(this.auctions.filter((auction) => asked.has(auction.id)).map(pastNoticeOf).map((notice) => ({
      ...notice,
      enteredParties: notice.enteredParties.filter(mine),
      bids: notice.bids.map((bid) => ({ ...bid, supplierPartyId: mine(bid.supplierPartyId) ? bid.supplierPartyId : null })),
    })));
  }

  lists(_snapshot: unknown, query: Parameters<PastNoticeReader["lists"]>[1]): ReturnType<PastNoticeReader["lists"]> {
    this.calls.lists += 1;
    const asked = new Set(query.auctionAttemptIds);
    return Promise.resolve(new Map(this.auctions.filter((auction) => asked.has(auction.id)).map((auction) => [auction.id, new Map(auction.entered
      .filter((party) => query.supplierPartyIds.includes(party) && !this.withoutList.has(party))
      .map((party) => [party, pastListOf(this.ownCell)]))])));
  }
}
