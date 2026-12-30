/**
 * @module 책임: 배정 기록에서 업체 하나가 공고 하나에서 받은 배수를 찾는 차례를 소유하고, 배수를 화면의 %와 원 금액으로 옮긴다(ADR 0142). 지난 값과
 * 공고 상세의 `그때 받은 값`이 같은 기록을 같은 차례로 읽는다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import { ledgerAmount, type LedgerValue } from "../../../application/auction-ledger-row";
import { positionBaseRelativeRate } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { multipleText } from "../../../domain/market-position-pick";
import { amountKey } from "./account-values";
import { byAuctionOf, type AssignmentsByAuction } from "./plan-auction-assignments";
import type { StoredValueSplitAssignment, ValueSplitState } from "./value-split-store";

export interface ReceivedCells {
  /** 이 기초금액에 남은 기록이다. */
  readonly recorded: StoredValueSplitAssignment | null;
  /** 기초금액이 바뀌기 전까지 센 마지막 기록이다. 배수는 그대로 이어진다. */
  readonly last: StoredValueSplitAssignment | null;
  /** 다른 계정에서 같은 사업자번호가 받은 배수다. */
  readonly elsewhereCell: number | null;
}

/** 다시 등록한 사업장은 번호가 새로 붙지만 같은 사업장이라 사업자번호로 찾는다. */
export type ReceivedIn = (businessNumbers: ReadonlySet<string>, auctionAttemptId: bigint, baseAmount: Money) => ReceivedCells;

/** 앞으로 넣을 공고와 같은 차례로 찾는다: 이 기초금액의 기록, 기초금액이 바뀌기 전 마지막 기록, 다른 계정에서 같은 사업자번호가 받은 기록이다. */
export function receivedIn(state: ValueSplitState): ReceivedIn {
  const mine = byAuctionOf(state.assignments);
  const elsewhere = byAuctionOf(state.elsewhere);
  return (businessNumbers, auctionAttemptId, baseAmount) => {
    const of = (assignments: AssignmentsByAuction) => (assignments.get(auctionAttemptId) ?? []).filter((entry) => businessNumbers.has(entry.businessNumber));
    const atBase = (entry: StoredValueSplitAssignment) => amountKey(entry.baseAmount) === amountKey(baseAmount);
    const [own, theirs] = [of(mine), of(elsewhere)];
    return {
      recorded: own.find(atBase) ?? null,
      last: own.at(-1) ?? null,
      elsewhereCell: (theirs.find(atBase) ?? theirs.at(-1))?.cell ?? null,
    };
  };
}

/**
 * 계정의 지금 활성 업체(`activeNumbers`)가 아닌 사업장이 이 공고에서 받은 칸이다. 해지한 사업장이 받은 값으로 이미 넣었을 수 있어, 앞으로 넣을 공고처럼
 * 남은 사업장에 다시 주지 않는다.
 */
export function reservedIn(state: ValueSplitState, activeNumbers: ReadonlySet<string>): (auctionAttemptId: bigint, baseAmount: Money) => readonly number[] {
  const received = receivedIn({ ...state, elsewhere: [] });
  const byAuction = byAuctionOf(state.assignments.filter((entry) => !activeNumbers.has(entry.businessNumber)));
  return (auctionAttemptId, baseAmount) => [...new Set((byAuction.get(auctionAttemptId) ?? []).map((entry) => entry.businessNumber))].flatMap((number) => {
    const { recorded, last } = received(new Set([number]), auctionAttemptId, baseAmount);
    return (recorded ?? last) === null ? [] : [(recorded ?? last)!.cell];
  });
}

/** 배수 하나가 이 공고에서 뜻하는 %와 원 금액이다. 나누는 공고는 하한 90%뿐이다. */
export function cellValueOf(cell: number, baseAmount: Money): LedgerValue {
  const rate = positionBaseRelativeRate(LEARNED_PICK_FLOOR_RATE as BidRate, multipleText(cell));
  return { rate, amount: ledgerAmount(baseAmount, rate) };
}
