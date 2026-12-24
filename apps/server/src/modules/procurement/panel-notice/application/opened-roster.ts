/**
 * @module 책임: 개찰한 공고의 명단에서 하한미달 업체 수, 내 등수, 낙찰 업체 다음으로 낮은 업체를 세고, 마감 전에 준 eatbid 값을 그 명단에 대본 판정을
 * 소유한다(#1389). 하한미달은 명단 화면과 같은 판정(`belowFloorAmount`)을 쓴다.
 */
import type { Money } from "@eatbid/domain";

import { baseRelativeOf, belowFloorAmount, ledgerAmount, type LedgerValue } from "../../application/auction-ledger-row";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { AuctionRosterRecord, RosterSubmissionRecord } from "../../application/auction-roster-reader";

export type EatbidVerdict = "won" | "lost" | "below-floor";

type FloorFacts = Pick<AuctionLedgerFactRecord, "floorRate" | "baseAmount" | "plannedAmount">;

export interface OpenedRoster {
  readonly rows: AuctionRosterRecord["rows"];
  readonly floorFacts: FloorFacts;
}

interface StandingBid {
  readonly row: RosterSubmissionRecord;
  readonly amount: Money;
}

function lower(left: Money, right: Money): number {
  const difference = minorUnits(left) - minorUnits(right);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** `Money`의 금액은 늘 소수 둘째 자리까지라 점만 떼면 전 단위 정수다. 부동소수로 견주지 않는다(AGENTS 15). */
function minorUnits(money: Money): bigint {
  return BigInt(money.amount.replace(".", ""));
}

/** 하한 이상인 투찰을 낮은 값부터 세운다. 하한을 모르면 한 줄도 하한 이상이라 할 수 없어 null이다. */
function standingBids({ rows, floorFacts }: OpenedRoster): readonly StandingBid[] | null {
  const judged = rows.map((row) => ({ row, amount: row.effectiveAmount, below: belowFloorAmount(row.effectiveAmount, floorFacts) }));
  if (rows.length > 0 && judged.every(({ below }) => below === null)) return null;
  return judged
    .flatMap(({ row, amount, below }) => (amount !== null && below === false ? [{ row, amount }] : []))
    .sort((left, right) => lower(left.amount, right.amount));
}

/** 하한보다 낮게 넣은 명단 줄 수다. 참여 업체 수(명단 줄 수)와 같은 셈이다. 하한을 모르면 null이다. */
export function belowFloorCountOf(roster: OpenedRoster): number | null {
  if (standingBids(roster) === null) return null;
  return roster.rows.filter((row) => belowFloorAmount(row.effectiveAmount, roster.floorFacts) === true).length;
}

/** 하한 이상 가운데 낮은 값부터 센 등수다. 나보다 낮게 넣은 다른 업체 수에 1을 더한다. 사이트의 공고 상세(`placeAmong`)와 같은 셈이다. */
export function placeOf(roster: OpenedRoster, supplierPartyId: bigint): number | null {
  const standing = standingBids(roster);
  const own = standing?.find(({ row }) => row.supplierPartyId === supplierPartyId);
  if (standing === null || own === undefined) return null;
  const ahead = standing.filter(({ row, amount }) => row.supplierPartyId !== supplierPartyId && lower(amount, own.amount) < 0);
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
 */
export function verdictOf(roster: OpenedRoster, value: Money, ownPartyId: bigint | null): EatbidVerdict | null {
  const below = belowFloorAmount(value, roster.floorFacts);
  if (below === null) return null;
  if (below) return "below-floor";
  const rival = standingBids(roster)?.find(({ row }) => row.supplierPartyId !== ownPartyId);
  if (rival === undefined) return null;
  return lower(value, rival.amount) <= 0 ? "won" : "lost";
}
