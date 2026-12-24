/**
 * @module 책임: 집계 화면이 고른 공고 몇 건을 장부와 같은 값으로 펼치는 일 — 고른 공고 id만 장부 사실로 읽고, 장부 합치기(`candidatesOf`)로
 * 사업장 줄을 만든 뒤 공고마다 묶기 — 을 소유한다. 낙찰 업체 순위의 `고른 업체의 낙찰 공고`(#1242), 값 방식 집계의 `놓친 공고`(#1241), 결과
 * 공고 목록의 줄과 찾기(#1244)가 쓴다.
 *
 * 집계는 결과 기간 셈 칸에서 공고를 고르고, 표의 값(하한·낙찰 값·낙찰 업체·내 값·결과)은 여기서 장부 읽기로 낸다 — 표와 장부가 같은 공고에서
 * 다른 값을 보이지 않게 한다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "./auction-ledger-reader";
import { roundWinnerOf, type LedgerValue, type LedgerWinner } from "./auction-ledger-row";
import { partiesOf, type MyLedgerBusiness } from "./my-auction-ledger";
import { candidatesOf, type Candidate } from "./my-auction-ledger-candidates";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";

/** 공고 하나를 장부 값으로 편 것이다. `mine`은 그 공고에 넣은 고른 사업장마다(사업장 id 작은 순)다. */
export interface LedgerAuctionRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  /** 공고 제목·공고번호다. 결과 공고 목록의 찾기가 읽고, 제목은 `include=title`을 물은 응답에도 실린다. */
  readonly title: string | null;
  readonly displayBidNo: string | null;
  readonly itemLabel: string | null;
  /** 명단 줄 수다. 명단을 관측하지 못했으면 0이 아니라 null이다. */
  readonly bidderCount: number | null;
  readonly baseAmount: Money;
  /** 하한율(예정가격 대비 %)이다. 관측하지 못했으면 null이다. */
  readonly floorRate: BidRate | null;
  readonly floor: LedgerValue | null;
  /** 낙찰 값이다. 결과가 낙찰이 아니면 null이다. */
  readonly winning: LedgerValue | null;
  /** 낙찰 업체다(장부 `winner`와 같은 규칙). 가리지 못했으면 null이다. */
  readonly winner: LedgerWinner | null;
  readonly mine: readonly { readonly registeredBusinessId: bigint; readonly value: LedgerValue | null; readonly result: MyAuctionLedgerResult }[];
}

/**
 * 고른 공고만 장부 사실로 읽어 공고마다 편다. 순서는 정하지 않는다 — 부르는 쪽이 자기 목록 순서로 놓는다. 빈 목록이면 읽지 않는다. 사업장 소유
 * 판정과 같은 스냅샷에서 부른다.
 */
export async function readLedgerAuctions(
  handle: TransactionHandle,
  reader: MyAuctionLedgerReader,
  input: { readonly window: AuctionLedgerWindow; readonly auctionAttemptIds: readonly bigint[]; readonly selected: readonly MyLedgerBusiness[] },
): Promise<LedgerAuctionRecord[]> {
  if (input.auctionAttemptIds.length === 0) return [];
  const window = { ...input.window, auctionAttemptIds: input.auctionAttemptIds };
  const parties = partiesOf(input.selected);
  const roster = parties.length === 0 ? [] : await reader.findRosterFacts(handle, { ...window, supplierPartyIds: parties });
  const observed = await reader.findObservedRounds(handle, { ...window, registeredBusinessIds: input.selected.map((business) => business.registeredBusinessId) });
  return ledgerAuctionsOf({ roster, observed }, input.selected, new Set(input.auctionAttemptIds));
}

function ledgerAuctionsOf(
  read: { readonly roster: readonly AuctionLedgerFactRecord[]; readonly observed: Parameters<typeof candidatesOf>[0]["observed"] },
  selected: readonly MyLedgerBusiness[],
  wanted: ReadonlySet<bigint>,
): LedgerAuctionRecord[] {
  const facts = new Map<bigint, Pick<AuctionLedgerFactRecord, "rosterObserved" | "itemLabel">>();
  for (const fact of read.roster) facts.set(fact.auctionAttemptId, fact);
  for (const { round } of read.observed) if (!facts.has(round.auctionAttemptId)) facts.set(round.auctionAttemptId, round);
  const byAuction = new Map<bigint, Candidate[]>();
  for (const candidate of candidatesOf({ selected, roster: read.roster, observed: read.observed })) {
    const id = candidate.facts.auctionAttemptId;
    if (wanted.has(id)) byAuction.set(id, [...byAuction.get(id) ?? [], candidate]);
  }
  return [...byAuction].flatMap(([auctionAttemptId, candidates]) => {
    const first = candidates[0];
    if (first === undefined) return [];
    const { facts: row } = first;
    const fact = facts.get(auctionAttemptId);
    return [{
      auctionAttemptId,
      openedAt: row.openedAt,
      organizationId: row.organizationId,
      organizationLabel: row.organizationLabel,
      title: row.title,
      displayBidNo: row.displayBidNo,
      itemLabel: fact?.itemLabel ?? null,
      bidderCount: fact?.rosterObserved === true ? row.bidderCount : null,
      baseAmount: row.baseAmount,
      floorRate: row.floorRate,
      floor: row.floor,
      winning: row.outcome.state === "awarded" ? row.outcome.winning : null,
      winner: roundWinnerOf({ winnerParty: first.winnerOf }, row.outcome) ?? null,
      mine: [...candidates]
        .sort((left, right) => (left.registeredBusinessId < right.registeredBusinessId ? -1 : 1))
        .map((candidate) => ({ registeredBusinessId: candidate.registeredBusinessId, value: candidate.facts.own?.value ?? null, result: candidate.result })),
    }];
  });
}
