/**
 * @module 책임: 홈 줄(공고 × 사업장) — 명단 줄과 확장 관측 줄을 (공고, 사업장) 하나로 합치기, 결과 말·순위·결과가 처음 실린 시각·다시 계산한
 * 값을 붙이기, 개찰 전 줄 — 을 홈 줄 사실에서 만든다(#1178).
 *
 * 줄을 합치는 규칙(`mergedLedgerRowsOf`)·결과 말(`ledgerResultOf`·`myAuctionLedgerResultOf`)·다시 계산한 값(`replayKey`)은 결과 장부·결과 기간 집계와
 * 같은 함수다. 홈이 따로 정하면 같은 공고가 홈 타임라인과 결과 화면에서 다른 결과로 보인다.
 */
import { Temporal } from "@eatbid/domain";

import { REPLAY_NOT_COMPUTED, replayKey, type LedgerReplay } from "./auction-ledger-replay";
import type { AuctionLedgerFactRecord } from "./auction-ledger-reader";
import {
  ledgerFloorOf,
  ledgerResultOf,
  ledgerRoundRowFacts,
  submittedValueOf,
  type LedgerOutcome,
  type LedgerOwnBid,
  type LedgerValue,
  type LedgerWinner,
} from "./auction-ledger-row";
import type { MyLedgerBusiness } from "./my-auction-ledger";
import { keyText, mergedLedgerRowsOf } from "./my-auction-ledger-candidates";
import type { ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { myAuctionLedgerResultOf, type MyAuctionLedgerResult } from "./my-auction-ledger-result";
import type { MyHomeRosterFactRecord } from "./my-home-reader";

export interface MyHomeOpenedState {
  readonly kind: "opened";
  readonly result: MyAuctionLedgerResult;
  readonly own: LedgerOwnBid | null;
  readonly rank: { readonly rank: number; readonly of: number } | null;
  readonly outcome: LedgerOutcome;
  /** 이 공고 하한 값이다. 장부 줄의 `floor`와 같은 셈이고 옮길 수 없으면 null이다. */
  readonly floor: LedgerValue | null;
  /** 낙찰 업체다. 확인하지 못했으면 null이다. */
  readonly winner: LedgerWinner | null;
  readonly replay: LedgerReplay;
  /** 우리 수집이 이 결과(명단)를 처음 실은 시각이다. 명단이 아직 없거나 모르면 null이다. */
  readonly publishedAt: Temporal.Instant | null;
}

/** 아직 개찰하지 않은 줄이다. 확장이 본 내가 넣은 값과 eaT 목록 참여 수의 마감 전 마지막 관측이다(없으면 null). */
export interface MyHomeBeforeOpeningState {
  readonly kind: "before-opening";
  readonly submitted: LedgerValue | null;
  readonly listedBidCount: { readonly count: number; readonly observedAt: Temporal.Instant } | null;
}

export interface MyHomeRowRecord {
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly title: string | null;
  /** 공고가 적은 품목 라벨 관측이다. */
  readonly itemLabel: string | null;
  readonly state: MyHomeOpenedState | MyHomeBeforeOpeningState;
}

/** 다시 계산한 값을 물을 업체 사실이다. 업체로 이어지지 않은 사업장의 확장 관측 줄은 물을 업체가 없다. */
export type ReplayPartyFact = Pick<AuctionLedgerFactRecord, "auctionAttemptId" | "floorRate" | "baseAmount" | "openedAt"> & {
  readonly supplierPartyId: bigint;
};

/** 다시 계산한 값을 붙이기 전의 줄이다. */
export interface MyHomeCandidate {
  readonly row: MyHomeRowRecord;
  readonly partyFact: ReplayPartyFact | null;
}

/**
 * 개찰한 줄이다. 명단 줄은 업체 투찰에서, 확장 관측 줄은 명단에 이 업체 줄이 없을 때만 남는다(장부·기간 집계와 같은 합치기). 관측 줄은 업체
 * 몫이 없어 순위와 결과가 처음 실린 시각을 읽지 않는다 — 그래서 관측 줄만 있는 결과는 새로 나온 결과로 세지 않는다.
 */
export function openedCandidatesOf(read: {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roster: readonly MyHomeRosterFactRecord[];
  readonly observed: readonly ObservedLedgerRoundRecord[];
}): MyHomeCandidate[] {
  return [...mergedLedgerRowsOf<MyHomeRosterFactRecord, MyHomeCandidate>({
    ...read,
    rosterRow: (fact, registeredBusinessId) => {
      const { outcome, own } = ledgerResultOf(fact);
      return {
        row: {
          auctionAttemptId: fact.auctionAttemptId,
          registeredBusinessId,
          openedAt: fact.openedAt,
          organizationId: fact.organizationId,
          organizationLabel: fact.organizationLabel,
          title: fact.title,
          itemLabel: fact.itemLabel,
          state: {
            kind: "opened",
            result: myAuctionLedgerResultOf({ outcome, own }, fact.rosterObserved),
            own,
            // 순위와 명단 줄 수가 같은 revision에서 와야 `n등 / m곳`이 같은 명단을 말한다. 둘 다 그 요약 revision의 값이다.
            rank: fact.ownRank === null || fact.rosterSize === null ? null : { rank: fact.ownRank, of: fact.rosterSize },
            outcome,
            floor: ledgerFloorOf(fact),
            winner: outcome.state === "awarded" ? fact.winner : null,
            replay: REPLAY_NOT_COMPUTED,
            publishedAt: fact.resultVisibleAt,
          },
        },
        partyFact: fact,
      };
    },
    observedRow: ({ registeredBusinessId, round }, party) => {
      const facts = ledgerRoundRowFacts(round);
      return {
        row: {
          auctionAttemptId: round.auctionAttemptId,
          registeredBusinessId,
          openedAt: round.openedAt,
          organizationId: round.organizationId,
          organizationLabel: round.organizationLabel,
          title: round.title,
          itemLabel: round.itemLabel ?? null,
          state: {
            kind: "opened",
            result: myAuctionLedgerResultOf(facts, round.rosterObserved),
            own: facts.own,
            rank: null,
            outcome: facts.outcome,
            floor: facts.floor,
            winner: facts.outcome.state === "awarded" ? round.winnerParty ?? null : null,
            replay: REPLAY_NOT_COMPUTED,
            publishedAt: null,
          },
        },
        // 업체로 이어진 사업장이면 그 업체의 값을 묻는다 — 장부 관측 줄의 `partyFact`와 같다.
        partyFact: party === null ? null : { ...round, supplierPartyId: party },
      };
    },
  })];
}

/** 다시 계산한 값을 붙인다. 물을 업체가 없거나 값이 없으면 `계산 전`이다(장부 `include=replay`와 같다). */
export function withReplay(candidates: readonly MyHomeCandidate[], values: ReadonlyMap<string, LedgerReplay>): MyHomeRowRecord[] {
  return candidates.map(({ row, partyFact }) => {
    if (row.state.kind !== "opened" || partyFact === null) return row;
    const replay = values.get(replayKey(partyFact.supplierPartyId, partyFact.auctionAttemptId)) ?? REPLAY_NOT_COMPUTED;
    return { ...row, state: { ...row.state, replay } };
  });
}

/**
 * 아직 개찰하지 않은 줄이다. 명단이 없어 확장이 넣은 금액을 관측한 공고만 안다(장부 개찰 전 줄과 같은 정의). 같은 (공고, 사업장) 관측이 여럿이어도
 * 한 줄이다.
 */
export function upcomingRowsOf(upcoming: readonly ObservedLedgerRoundRecord[]): MyHomeRowRecord[] {
  const seen = new Set<string>();
  const rows: MyHomeRowRecord[] = [];
  for (const { registeredBusinessId, round, submittedAmount, listedBidCount } of upcoming) {
    const key = keyText(round.auctionAttemptId, registeredBusinessId);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push({
      auctionAttemptId: round.auctionAttemptId,
      registeredBusinessId,
      openedAt: round.openedAt,
      organizationId: round.organizationId,
      organizationLabel: round.organizationLabel,
      title: round.title,
      itemLabel: round.itemLabel ?? null,
      state: {
        kind: "before-opening",
        submitted: submittedAmount === undefined || submittedAmount === null ? null : submittedValueOf(submittedAmount, round.baseAmount),
        listedBidCount: listedBidCount ?? null,
      },
    });
  }
  return rows;
}

/** 개찰 이른 순이다. 같은 시각이면 공고 id, 같은 공고면 사업장 id 작은 순 — 같은 요청이 늘 같은 순서를 낸다. */
export function earliestFirst(left: MyHomeRowRecord, right: MyHomeRowRecord): number {
  const byTime = Temporal.Instant.compare(left.openedAt, right.openedAt);
  if (byTime !== 0) return byTime;
  if (left.auctionAttemptId !== right.auctionAttemptId) return left.auctionAttemptId < right.auctionAttemptId ? -1 : 1;
  if (left.registeredBusinessId === right.registeredBusinessId) return 0;
  return left.registeredBusinessId < right.registeredBusinessId ? -1 : 1;
}

export function latestFirst(left: MyHomeRowRecord, right: MyHomeRowRecord): number {
  return -earliestFirst(left, right);
}
