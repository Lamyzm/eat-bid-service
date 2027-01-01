/**
 * @module 책임: 계정 단위 장부의 줄 후보 — 명단 줄과 확장 관측 줄을 (공고, 사업장) 하나로 합치기, 결과 말, 찾기, 결과 칩 건수, 두 정렬
 * (개찰 늦은 순·가까운 순), 공개 줄로 옮기기 — 를 소유한다. 읽기 순서와 쪽 나눔은 use case(`my-auction-ledger`)가 한다.
 */
import { Temporal } from "@eatbid/domain";

import type { AccountPassPeriod, AuctionLedgerFactRecord } from "./auction-ledger-reader";
import {
  beforePassOf,
  eatbidOf,
  insidePass,
  ledgerRoundRowFacts,
  ledgerRowFacts,
  ledgerShareOf,
  roundWinnerOf,
  type LedgerRowFacts,
} from "./auction-ledger-row";
import type { LearnedPickLookup } from "./learned-pick-reader";
import type { MyAuctionLedgerRowRecord, MyAuctionLedgerSummary, MyLedgerBusiness } from "./my-auction-ledger";
import type { LedgerRowKey, ObservedLedgerRoundRecord } from "./my-auction-ledger-reader";
import { myAuctionLedgerResultOf, type MyAuctionLedgerResult } from "./my-auction-ledger-result";

export interface Candidate {
  readonly registeredBusinessId: bigint;
  readonly facts: LedgerRowFacts;
  readonly result: MyAuctionLedgerResult;
  /** 학습 값을 물을 업체 사실이다. 업체로 이어지지 않은 사업장의 확장 관측 줄은 없다. */
  readonly partyFact: AuctionLedgerFactRecord | null;
  readonly winnerOf: AuctionLedgerFactRecord["winnerParty"];
}

/** 열쇠 하나를 고른 사업장의 줄 키로 편다. 업체 하나가 사업장 둘에 이어져 있으면 줄도 둘이다(사업장별 장부와 같다). */
export function rowKeysOf(key: LedgerRowKey, businesses: readonly MyLedgerBusiness[]): bigint[] {
  if (key.source === "observation") {
    return businesses.some((business) => business.registeredBusinessId === key.registeredBusinessId) ? [key.registeredBusinessId] : [];
  }
  return businesses.filter((business) => business.supplierPartyId === key.supplierPartyId).map((business) => business.registeredBusinessId);
}

/**
 * 명단 줄과 확장 관측 줄을 한 장부로 합친다. 같은 (공고, 사업장)에 명단 줄이 있으면 그것이 줄이다 — 관측 줄은 명단이 아직 없거나 명단에 그
 * 업체 줄이 없을 때만 남는다.
 */
export function candidatesOf(read: {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roster: readonly AuctionLedgerFactRecord[];
  readonly observed: readonly ObservedLedgerRoundRecord[];
}): Candidate[] {
  return [...mergedLedgerRowsOf({
    ...read,
    rosterRow: (fact, registeredBusinessId) => {
      const facts = ledgerRowFacts(fact);
      return { registeredBusinessId, facts, result: myAuctionLedgerResultOf(facts, fact.rosterObserved), partyFact: fact, winnerOf: fact.winnerParty };
    },
    observedRow: observedCandidate,
  })];
}

/**
 * 명단 줄과 확장 관측 줄을 (공고, 사업장) 하나로 합치는 규칙이다. 결과 장부의 줄(`candidatesOf`)과 결과 기간 집계가 이 한 규칙으로 줄을 고른다
 * — 둘이 따로 합치면 같은 달의 목록 수와 월별 실적 수가 어긋난다(#1174). 줄을 무엇으로 만들지는 부르는 쪽이 정한다. 여러 해의 줄을 만드는 쪽이 사이에
 * 쉴 수 있게 한 줄씩 내준다.
 */
export function* mergedLedgerRowsOf<Fact extends { readonly auctionAttemptId: bigint; readonly supplierPartyId: bigint }, Row>(read: {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roster: readonly Fact[];
  readonly observed: readonly ObservedLedgerRoundRecord[];
  readonly rosterRow: (fact: Fact, registeredBusinessId: bigint) => Row;
  readonly observedRow: (record: ObservedLedgerRoundRecord, supplierPartyId: bigint | null) => Row;
}): Generator<Row> {
  const seen = new Set<string>();
  for (const fact of read.roster) {
    for (const registeredBusinessId of rowKeysOf({ source: "roster", auctionAttemptId: fact.auctionAttemptId, supplierPartyId: fact.supplierPartyId }, read.selected)) {
      seen.add(keyText(fact.auctionAttemptId, registeredBusinessId));
      yield read.rosterRow(fact, registeredBusinessId);
    }
  }
  yield* observedRowsOf(read.observed, read.selected, seen, read.observedRow);
}

/** 확장 관측 줄이다. `seen`에 이미 있는 (공고, 사업장)은 건너뛰고, 낸 줄을 `seen`에 더한다. */
export function observedCandidatesOf(
  observed: readonly ObservedLedgerRoundRecord[],
  selected: readonly MyLedgerBusiness[],
  seen: Set<string>,
): Candidate[] {
  return observedRowsOf(observed, selected, seen, observedCandidate);
}

function observedRowsOf<Row>(
  observed: readonly ObservedLedgerRoundRecord[],
  selected: readonly MyLedgerBusiness[],
  seen: Set<string>,
  make: (record: ObservedLedgerRoundRecord, supplierPartyId: bigint | null) => Row,
): Row[] {
  const rows: Row[] = [];
  for (const record of observed) {
    const key = keyText(record.round.auctionAttemptId, record.registeredBusinessId);
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(make(record, selected.find((business) => business.registeredBusinessId === record.registeredBusinessId)?.supplierPartyId ?? null));
  }
  return rows;
}

function observedCandidate({ registeredBusinessId, round }: ObservedLedgerRoundRecord, party: bigint | null): Candidate {
  const facts = ledgerRoundRowFacts(round);
  return {
    registeredBusinessId,
    facts,
    result: myAuctionLedgerResultOf(facts, round.rosterObserved),
    // 업체로 이어진 사업장이면 그 업체의 사실이다 — 이 업체는 이 회차 명단에 줄이 없다(넣은 줄 0).
    partyFact: party === null ? null : { ...round, supplierPartyId: party },
    winnerOf: round.winnerParty,
  };
}

export function rowOf(
  candidate: Candidate,
  passPeriods: readonly AccountPassPeriod[],
  byParty: ReadonlyMap<bigint, ReadonlyMap<bigint, LearnedPickLookup>>,
  withBeforePass = false,
): MyAuctionLedgerRowRecord {
  const passed = insidePass(passPeriods, candidate.facts.openedAt);
  const { partyFact } = candidate;
  const lookup = partyFact === null ? undefined : byParty.get(partyFact.supplierPartyId)?.get(partyFact.auctionAttemptId);
  const eatbid = partyFact === null
    ? passed ? { state: "none", reason: "not-computed" } as const : { state: "none", reason: "outside-pass" } as const
    : eatbidOf(partyFact, passed, lookup);
  const winner = roundWinnerOf({ winnerParty: candidate.winnerOf }, candidate.facts.outcome);
  // 이용권 전 값은 물었을 때만 칸을 싣는다. 업체로 이어지지 않은 관측 줄은 물을 업체가 없어 null이다.
  const beforePass = !withBeforePass
    ? undefined
    : partyFact === null ? null : beforePassOf(partyFact, ledgerShareOf(passPeriods, partyFact.openedAt), lookup);
  return {
    ...candidate.facts,
    registeredBusinessId: candidate.registeredBusinessId,
    eatbid,
    ...(winner === undefined ? {} : { winner }),
    ...(beforePass === undefined ? {} : { beforePass }),
    result: candidate.result,
  };
}

/** 학교·기관 이름, 공고 제목, 공고번호 안의 부분일치다. 대소문자를 가리지 않는다. */
export function matchesSearch(facts: LedgerRowFacts, searchText: string | null): boolean {
  if (searchText === null) return true;
  const needle = searchText.toLocaleLowerCase("ko-KR");
  return [facts.organizationLabel, facts.title, facts.displayBidNo]
    .some((text) => text !== null && text.toLocaleLowerCase("ko-KR").includes(needle));
}

export function summaryOf(candidates: readonly Candidate[]): MyAuctionLedgerSummary {
  const count = (result: MyAuctionLedgerResult) => candidates.filter((candidate) => candidate.result === result).length;
  return {
    total: candidates.length,
    won: count("won"),
    aboveFloor: count("above-floor"),
    belowFloor: count("below-floor"),
    failed: count("failed"),
    unknown: count("unknown"),
    rosterPending: count("roster-pending"),
  };
}

/** 개찰 늦은 순이다. 같은 시각이면 공고 id, 같은 공고면 사업장 id 큰 순 — 쪽 키가 줄 하나를 정확히 가리키게 끝까지 정한다. */
export function newestFirst(left: Candidate, right: Candidate): number {
  const byTime = Temporal.Instant.compare(right.facts.openedAt, left.facts.openedAt);
  if (byTime !== 0) return byTime;
  if (left.facts.auctionAttemptId !== right.facts.auctionAttemptId) return left.facts.auctionAttemptId < right.facts.auctionAttemptId ? 1 : -1;
  if (left.registeredBusinessId === right.registeredBusinessId) return 0;
  return left.registeredBusinessId < right.registeredBusinessId ? 1 : -1;
}

/** 개찰 가까운 순이다. 같은 시각이면 공고 id, 같은 공고면 사업장 id 작은 순이다. */
export function soonestFirst(left: Candidate, right: Candidate): number {
  return -newestFirst(left, right);
}

export function keyText(auctionAttemptId: bigint, registeredBusinessId: bigint): string {
  return `${auctionAttemptId}-${registeredBusinessId}`;
}
