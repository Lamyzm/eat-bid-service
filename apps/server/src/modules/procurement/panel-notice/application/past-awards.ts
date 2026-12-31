/** @module 책임: 같은 기관의 회차 사실에서 이 공고와 하한율이 같은 지난 낙찰을 최근 것부터 고르는 규칙을 소유한다(#1389). */
import { maxPanelPastAwards } from "@eatbid/contracts";
import { Temporal, type BidRate } from "@eatbid/domain";

import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import { roundOutcomeOf, roundWinnerOf, type LedgerValue } from "../../application/auction-ledger-row";

export interface PastAwardRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly winnerName: string | null;
  /** 낙찰 업체다. 관측하지 못했으면 null이다. 내 사업장인지는 이름이 아니라 이 id로 가린다(AGENTS 2). */
  readonly winnerPartyId: bigint | null;
  readonly value: LedgerValue;
}

/** 낙찰 판정과 업체는 결과 화면 장부와 같은 규칙이다. 낙찰값을 기초금액 대비 %로 옮길 수 없는 회차는 견줄 수 없어 뺀다. */
export function pastAwardsOf(
  rounds: readonly AuctionLedgerFactRecord[],
  current: { readonly auctionAttemptId: bigint; readonly floorRate: BidRate },
): readonly PastAwardRecord[] {
  return rounds
    .filter((round) => round.floorRate === current.floorRate && round.auctionAttemptId !== current.auctionAttemptId)
    .flatMap((round) => {
      const outcome = roundOutcomeOf(round);
      if (outcome.state !== "awarded" || outcome.winning === null) return [];
      const winner = roundWinnerOf(round, outcome);
      return [{
        auctionAttemptId: round.auctionAttemptId,
        openedAt: round.openedAt,
        winnerName: winner?.label ?? null,
        winnerPartyId: winner?.supplierPartyId ?? null,
        value: outcome.winning,
      }];
    })
    .sort((left, right) => Temporal.Instant.compare(right.openedAt, left.openedAt)
      || (left.auctionAttemptId < right.auctionAttemptId ? 1 : -1))
    .slice(0, maxPanelPastAwards);
}
