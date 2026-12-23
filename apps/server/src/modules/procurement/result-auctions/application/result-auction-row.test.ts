import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import type { LedgerReplay } from "../../application/auction-ledger-replay";
import type { LedgerOwnBid, LedgerValue } from "../../application/auction-ledger-row";
import type { LedgerAuctionRecord } from "../../application/my-ledger-auctions";
import type { ResultTallyAuction, ResultTallyEntry } from "../../application/result-period-tally";
import { kstDate } from "../../domain/kst-day";
import { kstMonth } from "../../domain/kst-month";
import { resultAuctionRowOf } from "./result-auction-row";

const OPENED = Temporal.Instant.from("2026-11-05T05:00:00Z");
const value = (rate: string): LedgerValue => ({ rate: baseRelativeBidRate(canonicalDecimal(rate, 4)), amount: krw(canonicalDecimal("1000.00", 2)) });
const replay = (rate: string, won: boolean): LedgerReplay => ({ state: "value", value: value(rate), modelId: "k2", won, inSample: false });
const own = (rate: string, belowFloor: boolean): LedgerOwnBid => ({ value: value(rate), won: false, belowFloor });

/** 하한 89.1000, 낙찰 89.1100이다. 하한 바로 아래 값(89.0990)이 낙찰값에 가장 가깝다. */
const FLOOR = value("89.1000");
const WINNING = value("89.1100");

function entry(registeredBusinessId: bigint, ownValue: LedgerOwnBid, k2: LedgerReplay): ResultTallyEntry {
  return {
    day: kstDate("2026-11-05"),
    registeredBusinessId,
    result: ownValue.belowFloor === true ? "below-floor" : "above-floor",
    replay: k2,
    wonAmount: null,
    winnerPartyId: 9001n,
    models: new Map([["k2", k2], ["b0", { state: "none", reason: "not-computed" }], ["v6", { state: "none", reason: "not-computed" }]]),
    openedAt: OPENED,
    own: ownValue,
    floor: FLOOR,
    winning: WINNING,
  };
}

const ledger: LedgerAuctionRecord = {
  auctionAttemptId: 8002n,
  openedAt: OPENED,
  organizationId: 41n,
  organizationLabel: "다래초등학교",
  title: "축산물 구매",
  displayBidNo: "B-8002",
  itemLabel: null,
  bidderCount: 9,
  baseAmount: krw(canonicalDecimal("1000000.00", 2)),
  floorRate: bidRate(canonicalDecimal("90.000", 3)),
  floor: FLOOR,
  winning: WINNING,
  winner: { supplierPartyId: 9001n, label: "가나푸드" },
  mine: [],
};

describe("결과 공고 목록의 공고 한 줄(#1244)", () => {
  test("방식 값은 하한 위 값이 따로 있으면 낙찰값에 더 가까운 하한미달 값을 대표로 고르지 않는다", () => {
    const auction: ResultTallyAuction = {
      month: kstMonth("2026-11"),
      auctionAttemptId: 8002n,
      entries: [entry(3n, own("89.0990", true), replay("89.0990", false)), entry(5n, own("91.0000", false), replay("91.0000", false))],
    };
    const row = resultAuctionRowOf(auction, ledger);
    expect(row.methods.k2).toEqual({ value: value("91.0000"), won: false, belowFloor: false });
    expect(row.own).toEqual(value("91.0000"));
    expect(row.result).toBe("above-floor");
    // 사업장 순서는 낙찰값에 가까운 순이라 하한미달 사업장이 먼저다. 사업장마다의 방식 값은 제 값 그대로다.
    expect(row.mine.map((each) => each.registeredBusinessId)).toEqual([3n, 5n]);
    expect(row.mine[0]?.methods.k2).toEqual({ value: value("89.0990"), won: false, belowFloor: true });
  });

  test("낙찰인 방식 값이 있으면 그중 가장 낮은 값이 대표다", () => {
    const auction: ResultTallyAuction = {
      month: kstMonth("2026-11"),
      auctionAttemptId: 8002n,
      entries: [entry(3n, own("89.5000", false), replay("89.1050", true)), entry(5n, own("89.6000", false), replay("89.1020", true))],
    };
    expect(resultAuctionRowOf(auction, ledger).methods.k2?.value).toEqual(value("89.1020"));
  });
});
