/**
 * @module 책임: 공고 하나의 단계(개찰 전·명단 대기·낙찰·유찰·결과 모름)와 하한선·낙찰 값·명단 줄마다의 기초금액 대비 %·상태를 한 번에
 * 정한다. 위 사실 칸·사업장 값·그래프·명단 표가 모두 이 결과를 읽어 같은 공고를 다른 숫자로 말하지 않게 한다.
 *
 * 장부 줄(#307)이 있으면 그 줄이 권위다 — 결과 화면이 같은 줄을 읽으므로 하한선·낙찰 값이 두 화면에서 같다. 장부 줄이 없을 때(이어진
 * 사업장이 없거나 12달 밖 공고)만 명단에서 같은 식으로 옮기고, 낙찰 결정이 관측되지 않았으면 낙찰자를 추측하지 않는다(AGENTS 3).
 */
import type { AuctionRosterV1Response, AuctionV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';
import { Temporal } from '@eatbid/domain';

import { baseRelativeOf, scaled } from './base-rate';

export type Phase = 'before-open' | 'waiting' | 'awarded' | 'failed' | 'unknown';

/** 명단 줄의 상태다. 쓸 수 없는 투찰률(음수·수천, ADR 0053)이나 하한율을 모르면 `unknown`이다. */
export type EntryState = 'won' | 'above' | 'below' | 'unknown';

export interface RosterEntry {
  readonly key: string;
  readonly rank: number | null;
  /** 이름을 가린 업체(#681)는 ID도 null이다. */
  readonly supplierPartyId: string | null;
  readonly name: string;
  /** 기초금액 대비 %(소수 넷째)다. 예정가격을 모르거나 쓸 수 없는 투찰률이면 null이다. */
  readonly rate: string | null;
  readonly state: EntryState;
}

export interface AuctionOutcome {
  readonly phase: Phase;
  readonly floor: string | null;
  readonly winning: string | null;
  readonly winnerName: string | null;
  /** 명단을 관측했으면 개찰 순위순 줄이다. 관측하지 못했으면 null이다. */
  readonly entries: readonly RosterEntry[] | null;
}

const NO_NAME = '업체 이름 없음';

/** 원천 투찰률은 음수·수천도 관측된다. 장부와 같은 경계(0 초과 200 미만)만 값으로 센다. */
function usable(rate: string): boolean {
  const value = scaled(rate, 3);
  return value > BigInt(0) && value < BigInt(200_000);
}

function convert(rate: string, auction: AuctionV1Response): string | null {
  const planned = auction.pricing.plannedAmount;
  // 예정가격 0은 eaT가 추첨 전·유찰 회차에 보내는 값이라 금액이 아니다(장부와 같은 해석).
  if (planned === null || scaled(planned.amount, 2) === BigInt(0)) return null;
  return baseRelativeOf(rate, planned.amount, auction.pricing.baseAmount.amount);
}

function opened(auction: AuctionV1Response, now: string): boolean {
  const at = auction.schedule.openedAt ?? auction.schedule.deadlineAt;
  if (at === null) return false;
  return Temporal.Instant.compare(Temporal.Instant.from(now), Temporal.Instant.from(at)) >= 0;
}

function phaseOf(
  ledger: AuctionLedgerRowWire | null,
  roster: AuctionRosterV1Response | null,
  auction: AuctionV1Response,
  now: string
): Phase {
  const observed = roster?.state === 'observed';
  if (ledger !== null) {
    if (ledger.outcome.state === 'awarded') return 'awarded';
    if (ledger.outcome.state === 'failed') return 'failed';
    return observed ? 'unknown' : 'waiting';
  }
  if (!opened(auction, now)) return 'before-open';
  if (!observed) return 'waiting';
  return roster?.award === null ? 'unknown' : 'awarded';
}

function sortedRows(roster: AuctionRosterV1Response) {
  return roster.rows.toSorted(
    (left, right) =>
      (left.rank ?? Number.MAX_SAFE_INTEGER) - (right.rank ?? Number.MAX_SAFE_INTEGER) ||
      left.rosterOrdinal - right.rosterOrdinal
  );
}

/**
 * 낙찰 줄은 관측된 낙찰 결정이 먼저다. 결정이 없으면 장부가 낙찰로 판정한 공고에서만 하한 위 최저 줄을 낙찰로 표시한다 — 장부 없이
 * 하한 위 최저를 낙찰로 읽으면 단독입찰 유찰(#310)을 낙찰로 꾸민다.
 */
function winnerOrdinal(
  roster: AuctionRosterV1Response,
  phase: Phase,
  floorRate: string | null
): number | null {
  if (roster.award !== null) return roster.award.rosterOrdinal;
  if (phase !== 'awarded' || floorRate === null) return null;
  const floor = scaled(floorRate, 3);
  const valid = roster.rows.filter(
    (row) => usable(row.bidRate.value) && scaled(row.bidRate.value, 3) >= floor
  );
  const lowest = valid.toSorted(
    (left, right) =>
      Number(scaled(left.bidRate.value, 3) - scaled(right.bidRate.value, 3)) ||
      (left.rank ?? Number.MAX_SAFE_INTEGER) - (right.rank ?? Number.MAX_SAFE_INTEGER)
  )[0];
  return lowest?.rosterOrdinal ?? null;
}

function entriesOf(
  roster: AuctionRosterV1Response,
  auction: AuctionV1Response,
  winner: number | null
): RosterEntry[] {
  const floorRate = auction.terms?.floorRate?.value ?? null;
  return sortedRows(roster).map((row) => {
    const rate = row.bidRate.value;
    const fit = usable(rate);
    let state: EntryState = 'unknown';
    if (row.rosterOrdinal === winner) state = 'won';
    else if (fit && floorRate !== null)
      state = scaled(rate, 3) < scaled(floorRate, 3) ? 'below' : 'above';
    return {
      key: row.submissionId,
      rank: row.rank,
      supplierPartyId: row.supplier.supplierPartyId,
      name: row.supplier.name ?? NO_NAME,
      rate: fit ? convert(rate, auction) : null,
      state
    };
  });
}

export function auctionOutcome(input: {
  readonly auction: AuctionV1Response;
  readonly ledger: AuctionLedgerRowWire | null;
  readonly roster: AuctionRosterV1Response | null;
  readonly now: string;
}): AuctionOutcome {
  const { auction, ledger, roster } = input;
  const phase = phaseOf(ledger, roster, auction, input.now);
  const floorRate = auction.terms?.floorRate?.value ?? null;
  const observed = roster !== null && roster.state === 'observed' ? roster : null;
  const winner = observed === null ? null : winnerOrdinal(observed, phase, floorRate);
  const entries = observed === null ? null : entriesOf(observed, auction, winner);
  const winnerEntry = entries?.find((entry) => entry.state === 'won') ?? null;
  const ledgerWinning =
    ledger?.outcome.state === 'awarded' ? (ledger.outcome.winning?.rate.value ?? null) : null;
  const floor =
    ledger !== null
      ? (ledger.floor?.rate.value ?? null)
      : floorRate === null
        ? null
        : convert(floorRate, auction);
  return {
    phase,
    floor: phase === 'before-open' ? null : floor,
    winning:
      phase !== 'awarded' ? null : ledger !== null ? ledgerWinning : (winnerEntry?.rate ?? null),
    winnerName: phase === 'awarded' ? (winnerEntry?.name ?? null) : null,
    entries
  };
}
