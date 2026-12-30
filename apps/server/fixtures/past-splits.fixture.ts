/**
 * 지난 공고의 나눈 값을 시험할 합성 계정이다. 업체 번호가 71이면 사업장 번호는 11이고, 공고 하나는 기초금액 1,000만 원·하한 90%다. 예정가격과 경쟁은 공고
 * 번호로 정해 다시 돌려도 같다.
 */
import { canonicalDecimal, krw, Temporal, type Money } from "@eatbid/domain";

import type { PastNoticeReader } from "../src/modules/procurement/shared/value-split/application/past-splits";
import type { PastBid, PastNotice, PastSubmission } from "../src/modules/procurement/shared/value-split/domain/past-value-split";
import { kstMonth, kstMonthOf } from "../src/modules/procurement/domain/kst-month";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../src/modules/procurement/domain/market-position-pick";
import { createUnitOfWork } from "../src/platform/database/unit-of-work";

export const PAST_BASE: Money = krw(canonicalDecimal("10000000.00", 2));
export const directSnapshot = createUnitOfWork({ transaction: (work) => work({} as never) });

const bid = (ratio: number, supplierPartyId: bigint | null): PastBid =>
  ({ ratio: floorRelativeRatio(canonicalDecimal(ratio.toFixed(FLOOR_RELATIVE_RATIO_SCALE), FLOOR_RELATIVE_RATIO_SCALE)), supplierPartyId });

export interface PastAuction {
  readonly id: bigint;
  readonly openedAt: Temporal.Instant;
  /** 넣은 순서대로의 계정 업체다. 한 시간 간격으로 개찰 이틀 전에 넣었다. */
  readonly entered: readonly bigint[];
}

export function pastNoticeOf(auction: PastAuction): PastNotice {
  const seed = Number(auction.id);
  return {
    auctionAttemptId: auction.id,
    openedMonth: kstMonthOf(auction.openedAt),
    baseAmount: PAST_BASE,
    plannedAmount: krw(canonicalDecimal(`${9_850_000 + (seed * 7_919) % 300_000}.00`, 2)),
    accountParties: [...auction.entered].sort((left, right) => left < right ? -1 : 1),
    bids: [
      ...[0.988, 0.995, 1.001].map((ratio, index) => bid(ratio + ((seed * (13 + index * 4)) % 9) / 1000, null)),
      ...auction.entered.map((party, index) => bid(0.997 + index / 1000, party)),
    ].sort((left, right) => left.ratio < right.ratio ? -1 : 1),
  };
}

/** 창마다 공고 `perMonth`건에 `entered`가 모두 넣은 석 달 넘는 기록이다. */
export function pastAuctionsFrom(from: string, months: number, perMonth: number, entered: readonly bigint[]): readonly PastAuction[] {
  return Array.from({ length: months * perMonth }, (_, index) => ({
    id: BigInt(5_000 + index),
    openedAt: Temporal.Instant.from(`${monthText(from, Math.floor(index / perMonth))}-15T02:00:00Z`),
    entered: [...entered.slice(index % entered.length), ...entered.slice(0, index % entered.length)],
  }));
}

function monthText(from: string, offset: number): string {
  return Temporal.PlainYearMonth.from(kstMonth(from)).add({ months: offset }).toString();
}

export class MemoryPastNoticeReader implements PastNoticeReader {
  readonly calls = { submissions: 0, notices: 0 };
  readonly windows: { readonly openedFrom: string; readonly openedBefore: string }[] = [];

  constructor(readonly auctions: PastAuction[]) {}

  submissions(_snapshot: unknown, query: Parameters<PastNoticeReader["submissions"]>[1]): ReturnType<PastNoticeReader["submissions"]> {
    this.calls.submissions += 1;
    const asked = this.auctions.filter((auction) => query.auctionAttemptIds.includes(auction.id));
    return Promise.resolve(new Map(asked.map((auction) => [auction.id, auction.entered.flatMap((supplierPartyId, index): PastSubmission[] =>
      query.supplierPartyIds.includes(supplierPartyId)
        ? [{ supplierPartyId, submittedAt: auction.openedAt.subtract({ hours: 48 - index }) }]
        : [])])));
  }

  notices(_snapshot: unknown, query: Parameters<PastNoticeReader["notices"]>[1]): ReturnType<PastNoticeReader["notices"]> {
    this.calls.notices += 1;
    this.windows.push({ openedFrom: query.openedFrom.toString(), openedBefore: query.openedBefore.toString() });
    return Promise.resolve(this.auctions
      .filter((auction) => Temporal.Instant.compare(auction.openedAt, query.openedFrom) >= 0
        && Temporal.Instant.compare(auction.openedAt, query.openedBefore) < 0
        && auction.entered.some((party) => query.supplierPartyIds.includes(party)))
      .map(pastNoticeOf));
  }
}
