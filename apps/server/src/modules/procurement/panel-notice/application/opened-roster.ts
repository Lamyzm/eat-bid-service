/**
 * @module 책임: 개찰한 공고의 명단에서 하한미달 업체 수, 내 등수, 낙찰 업체 다음으로 낮은 업체를 세고, 마감 전에 준 eatbid 값을 그 명단에 대본 판정을
 * 소유한다(#1389). 하한미달은 명단 조회가 줄마다 낸 판정을 그대로 쓴다.
 */
import type { Money } from "@eatbid/domain";

import { baseRelativeOf, belowFloorAmount, compareAmounts, compareBidRates, ledgerAmount, type LedgerValue } from "../../application/auction-ledger-row";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { AuctionRosterRecord, RosterSubmissionRecord } from "../../application/auction-roster-reader";

export type EatbidVerdict = "won" | "lost" | "below-floor";
export type FloorFacts = Pick<AuctionLedgerFactRecord, "floorRate" | "baseAmount" | "plannedAmount">;

export interface OpenedRoster {
  readonly rows: AuctionRosterRecord["rows"];
  /** 명단 조회가 줄의 `rosterOrdinal`마다 이미 낸 하한미달 판정이다. 금액이나 하한을 모르면 null이다. */
  readonly belowFloor: ReadonlyMap<number, boolean | null>;
  readonly floorFacts: FloorFacts;
}

interface StandingBid {
  readonly row: RosterSubmissionRecord;
  readonly amount: Money;
}

const belowOf = (roster: OpenedRoster, row: RosterSubmissionRecord) => roster.belowFloor.get(row.rosterOrdinal) ?? null;

/** 하한 이상인 투찰을 낮은 값부터 세운다. 하한을 모르면 한 줄도 하한 이상이라 할 수 없어 null이다. */
function standingBids(roster: OpenedRoster): readonly StandingBid[] | null {
  const { rows } = roster;
  if (rows.length > 0 && rows.every((row) => belowOf(roster, row) === null)) return null;
  return rows
    .flatMap((row) => (row.effectiveAmount !== null && belowOf(roster, row) === false ? [{ row, amount: row.effectiveAmount }] : []))
    .sort((left, right) => compareAmounts(left.amount, right.amount));
}

/** 하한보다 낮게 넣은 명단 줄 수다. 참여 업체 수(명단 줄 수)와 같은 셈이다. 하한을 모르면 null이다. */
export function belowFloorCountOf(roster: OpenedRoster): number | null {
  if (standingBids(roster) === null) return null;
  return roster.rows.filter((row) => belowOf(roster, row) === true).length;
}

/** 이 업체가 넣은 줄이 모두 하한미달인가다. 하한 이상 줄이 하나라도 있으면 아니고, 줄이 없거나 판정하지 못한 줄뿐이면 null이다. */
export function ownBelowFloor(roster: OpenedRoster, supplierPartyId: bigint): boolean | null {
  const judged = roster.rows.filter((row) => row.supplierPartyId === supplierPartyId).map((row) => belowOf(roster, row));
  if (judged.includes(false)) return false;
  return judged.length > 0 && judged.every((below) => below === true) ? true : null;
}

/**
 * 하한 이상 가운데 낮은 투찰률부터 센 등수다. 나보다 낮게 넣은 다른 업체 수에 1을 더하고, 투찰률이 같으면 같은 등수다. 사이트의 공고 상세(`placeAmong`)와
 * 같은 셈이다. 금액으로 견주면 투찰률이 같은 두 업체가 사이트에서는 공동 1등, 패널에서는 1등과 2등이 된다.
 */
export function placeOf(roster: OpenedRoster, supplierPartyId: bigint): number | null {
  const standing = standingBids(roster);
  const own = standing?.find(({ row }) => row.supplierPartyId === supplierPartyId);
  if (standing === null || own === undefined) return null;
  const ahead = standing.filter(({ row }) => row.supplierPartyId !== supplierPartyId && compareBidRates(row.bidRate, own.row.bidRate) < 0);
  return 1 + new Set(ahead.map(({ row }) => row.supplierPartyId)).size;
}

/** 낙찰 업체를 뺀 하한 이상 가운데 가장 낮은 업체다. 값은 낙찰값과 같은 길(투찰률 × 예정가격 ÷ 기초금액)로 만든다. */
export function runnerUpOf(roster: OpenedRoster, winnerPartyId: bigint): { readonly name: string | null; readonly value: LedgerValue } | null {
  const next = standingBids(roster)?.find(({ row }) => row.supplierPartyId !== winnerPartyId);
  const { plannedAmount, baseAmount } = roster.floorFacts;
  if (next === undefined || plannedAmount === null) return null;
  const rate = baseRelativeOf(next.row.bidRate, plannedAmount, baseAmount);
  return rate === null ? null : { name: next.row.supplierName, value: { rate, amount: ledgerAmount(baseAmount, rate) } };
}

/**
 * 내 투찰 대신 이 값을 넣었다면 어땠을지다. 다른 업체의 투찰과 하한은 그대로 둔다. 다시 계산한 성적(PDR-0034)처럼 다른 업체의 가장 낮은 값과 같아도
 * 낙찰로 센다. 하한 이상인 다른 업체가 없으면 단독입찰이라 낙찰인지 유찰인지 가리지 않는다.
 *
 * `siblings`는 같은 계정의 다른 업체가 받은 값이다. 그 업체의 실제 투찰을 빼고 받은 값으로 견준다 — 실제 투찰을 두면 한 계정의 두 곳이 같은 공고에서 모두
 * 낙찰이 된다. 받은 값이 서로 같으면 아직 나누기 전의 값이라 누가 낙찰인지 가리지 않는다.
 */
export function verdictOf(
  roster: OpenedRoster, value: Money, ownPartyId: bigint | null, siblings: ReadonlyMap<bigint, Money> = new Map(),
): EatbidVerdict | null {
  const below = belowFloorAmount(value, roster.floorFacts);
  if (below === null) return null;
  if (below) return "below-floor";
  const rival = standingBids(roster)?.find(({ row }) => row.supplierPartyId !== ownPartyId && !siblings.has(row.supplierPartyId));
  const [sibling] = [...siblings.values()].filter((amount) => belowFloorAmount(amount, roster.floorFacts) === false).sort(compareAmounts);
  if (rival === undefined && sibling === undefined) return null;
  if (rival !== undefined && compareAmounts(value, rival.amount) > 0) return "lost";
  const order = sibling === undefined ? -1 : compareAmounts(value, sibling);
  return order === 0 ? null : order < 0 ? "won" : "lost";
}
