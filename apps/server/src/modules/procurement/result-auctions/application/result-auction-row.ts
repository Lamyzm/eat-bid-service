/**
 * @module 책임: 결과 공고 목록의 공고 한 줄 — 장부 값으로 편 공고(기관·품목·참여 수·하한·낙찰·낙찰 업체)에 셈 칸의 사업장 기록(결과·내 값·방식 넷의
 * 값)을 붙이고, 공고 결과·대표 내 값·방식마다 대표 값·사업장 순서를 정하는 일 — 을 소유한다(PDR-0038 결정 9, #1244).
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { LedgerValue, LedgerWinner } from "../../application/auction-ledger-row";
import { auctionResultOf, belowFloorOf, representativeOf, representativeOwnOf } from "../../application/auction-representative";
import type { MyAuctionLedgerResult } from "../../application/my-auction-ledger-result";
import type { LedgerAuctionRecord } from "../../application/my-ledger-auctions";
import { pickedReplay, type ReplayPick } from "../../application/replay-comparison";
import type { ResultTallyAuction, ResultTallyEntry } from "../../application/result-period-tally";
import { RESULT_AUCTION_PICKS } from "./result-auction-list";

/** 방식 하나의 값이다. 값이 없으면 null이다. */
export type ResultAuctionMethodValue = { readonly value: LedgerValue; readonly won: boolean; readonly belowFloor: boolean | null } | null;
export type ResultAuctionMethods = Readonly<Record<ReplayPick, ResultAuctionMethodValue>>;

export interface ResultAuctionRowRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly itemLabel: string | null;
  readonly title: string | null;
  readonly bidderCount: number | null;
  readonly baseAmount: Money;
  readonly floorRate: BidRate | null;
  readonly floor: LedgerValue | null;
  readonly winning: LedgerValue | null;
  readonly winner: LedgerWinner | null;
  readonly result: MyAuctionLedgerResult;
  readonly own: LedgerValue | null;
  readonly methods: ResultAuctionMethods;
  readonly mine: readonly {
    readonly registeredBusinessId: bigint;
    readonly value: LedgerValue | null;
    readonly result: MyAuctionLedgerResult;
    readonly methods: ResultAuctionMethods;
  }[];
}

/**
 * 공고 한 줄이다. 결과·내 값·방식 값은 셈 칸의 줄에서 고른다 — 건수(`countsOf`)와 같은 줄이라 줄의 결과와 칩의 건수가 어긋나지 않는다. 기관·품목·
 * 참여 수·낙찰 업체는 장부 읽기의 값이다.
 */
export function resultAuctionRowOf(auction: ResultTallyAuction, ledger: LedgerAuctionRecord): ResultAuctionRowRecord {
  const { floor, winning } = ledger;
  return {
    auctionAttemptId: auction.auctionAttemptId,
    openedAt: ledger.openedAt,
    organizationId: ledger.organizationId,
    organizationLabel: ledger.organizationLabel,
    itemLabel: ledger.itemLabel,
    title: ledger.title,
    bidderCount: ledger.bidderCount,
    baseAmount: ledger.baseAmount,
    floorRate: ledger.floorRate,
    floor,
    winning,
    winner: ledger.winner,
    result: auctionResultOf(auction.entries),
    own: representativeOwnOf(auction.entries.map((entry) => entry.own ?? null)),
    methods: methodsOf(auction.entries, floor),
    mine: [...auction.entries]
      .sort((left, right) => closerToWinning(left, right, winning))
      .map((entry) => ({
        registeredBusinessId: entry.registeredBusinessId,
        value: entry.own?.value ?? null,
        result: entry.result,
        methods: methodsOf([entry], floor),
      })),
  };
}

/**
 * 줄들의 방식마다 대표 값이다. 낙찰인 값 가운데 가장 낮은 값 → 하한 위 값 가운데 가장 낮은 값 → 하한미달 값 가운데 가장 높은 값 순서다
 * (`representativeOf`). 줄 하나를 주면 그 사업장의 방식 값이다.
 */
function methodsOf(entries: readonly ResultTallyEntry[], floor: LedgerValue | null): ResultAuctionMethods {
  const valueOf = (pick: ReplayPick): ResultAuctionMethodValue => {
    const values = entries.flatMap((entry) => {
      const replay = pickedReplay(entry, pick);
      return replay.state === "value" ? [{ value: replay.value, won: replay.won, belowFloor: belowFloorOf(replay.value, floor) }] : [];
    });
    return representativeOf(values);
  };
  const [selected, k2, b0, v6] = RESULT_AUCTION_PICKS.map(valueOf);
  return { selected: selected ?? null, k2: k2 ?? null, b0: b0 ?? null, v6: v6 ?? null };
}

/** 낙찰값에 가까운 사업장부터다. 낙찰값이나 내 값을 모르면 뒤로 가고, 같으면 사업장 id 작은 순이다. */
function closerToWinning(left: ResultTallyEntry, right: ResultTallyEntry, winning: LedgerValue | null): number {
  const leftGap = gapTo(left.own?.value ?? null, winning);
  const rightGap = gapTo(right.own?.value ?? null, winning);
  if (leftGap !== rightGap) {
    if (leftGap === null) return 1;
    if (rightGap === null) return -1;
    return leftGap < rightGap ? -1 : 1;
  }
  return left.registeredBusinessId === right.registeredBusinessId ? 0 : left.registeredBusinessId < right.registeredBusinessId ? -1 : 1;
}

function gapTo(value: LedgerValue | null, winning: LedgerValue | null): bigint | null {
  if (value === null || winning === null) return null;
  const difference = scaled(value.rate) - scaled(winning.rate);
  return difference < 0n ? -difference : difference;
}

function scaled(rate: string): bigint {
  const [whole, fraction = ""] = rate.split(".");
  return BigInt(`${whole}${fraction.padEnd(4, "0").slice(0, 4)}`);
}
