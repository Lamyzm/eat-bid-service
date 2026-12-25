/**
 * @module 책임: 이미 넣은 공고 하나에서 계정의 업체마다 나눈 값의 칸과, 그 값들을 함께 넣었을 때 누가 낙찰인지를 정하는 규칙을 소유한다(ADR 0142,
 * #1416). 앞으로 넣을 공고와 같은 배정 규칙(`planValueSplit`)을 부르고 순서만 실제로 넣은 시각으로 정한다. 읽기와 보관은 모른다.
 */
import { Temporal, type BidRate, type Money } from "@eatbid/domain";

import { positionAmount, scaled } from "../../../domain/bid-position-rule";
import { kstMonthOf, type KstMonth } from "../../../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { FLOOR_RELATIVE_RATIO_SCALE, multipleText, type FloorRelativeRatio } from "../../../domain/market-position-pick";
import { planValueSplit, turnOf, VALUE_SPLIT_RULE_VERSION } from "./plan-value-split";
import type { SplitGain } from "./split-gain";

/**
 * 지난 공고를 나눈 규칙의 판이다. 배정 규칙이 바뀌면 함께 바뀌고, 순서나 낙찰 판정처럼 지난 공고에만 있는 규칙을 바꾸면 앞 이름을 올린다(AGENTS 7).
 */
export const PAST_SPLIT_RULE_VERSION = `past-${VALUE_SPLIT_RULE_VERSION}`;

/** 계정의 업체 하나가 이 공고에서 값을 정할 때 쓰는 재료다. */
export interface PastSplitFirm {
  readonly supplierPartyId: bigint;
  /** 등록 순을 정하는 사업장 번호다. 업체 하나에 사업장이 둘이면 먼저 등록한 쪽이다. */
  readonly registeredBusinessId: bigint;
  /** 재생 성적이 고른 이 업체 모델 값의 칸이다. 성적이 없으면 null이다. */
  readonly ownCell: number | null;
  /** 이 공고·기초금액에 남은 배정 기록의 칸과 순번이다. */
  readonly recorded: { readonly cell: number; readonly sequence: number } | null;
  /** 이 공고에 기초금액이 다른 배정 기록만 있을 때 그 마지막 칸이다. */
  readonly carriedCell: number | null;
  /** 같은 사업자번호가 다른 계정에서 받은 칸이다. */
  readonly elsewhereCell: number | null;
}

/** 이 공고에 실제로 넣은 계정 업체다. 투찰 시각을 모르면 null이다. */
export interface PastSubmission {
  readonly supplierPartyId: bigint;
  readonly submittedAt: Temporal.Instant | null;
}

export interface PastBid {
  /** 하한 기준 배수다(투찰률 ÷ 하한율 × 예정가격 ÷ 기초금액). */
  readonly ratio: FloorRelativeRatio;
  /** 계정 업체의 투찰이면 그 업체다. 다른 업체면 null이다. */
  readonly supplierPartyId: bigint | null;
}

/** 개찰이 끝난 하한 90% 공고 하나의 사실이다. 마지막 개정본의 것이다. */
export interface PastNotice {
  readonly auctionAttemptId: bigint;
  readonly openedMonth: KstMonth;
  readonly baseAmount: Money;
  readonly plannedAmount: Money;
  /** 계정 업체 가운데 이 개정본에 투찰 줄이 있는 업체다. */
  readonly accountParties: readonly bigint[];
  /** 견줄 수 있는 투찰 전부다(투찰률 순). */
  readonly bids: readonly PastBid[];
}

export interface PastSplitValue {
  readonly cell: number;
  readonly won: boolean;
}

/**
 * 이 공고의 번호 순서다. 실제로 넣은 시각이 이른 업체가 앞이다. 시각이 같거나 모르면 등록 순을 공고 번호로 돌린 순서(`turnOf`)로 정하고, 시각을 모르는
 * 업체는 아는 업체 뒤에 선다.
 */
export function submissionTurn(auctionAttemptId: bigint, firms: readonly PastSplitFirm[], submissions: readonly PastSubmission[]): readonly bigint[] {
  const submitted = new Map(submissions.map((entry) => [entry.supplierPartyId, entry.submittedAt]));
  const byBusiness = new Map(firms.flatMap((firm) => submitted.has(firm.supplierPartyId) ? [[firm.registeredBusinessId, firm] as const] : []));
  const ids = [...byBusiness.keys()].sort((left, right) => left < right ? -1 : 1);
  const rank = new Map(turnOf(auctionAttemptId, ids, new Set()).map((id, index) => [id, index]));
  const timeOf = (id: bigint) => submitted.get(byBusiness.get(id)!.supplierPartyId) ?? null;
  return ids.sort((left, right) => {
    const [leftAt, rightAt] = [timeOf(left), timeOf(right)];
    if (leftAt !== null && rightAt !== null) return Temporal.Instant.compare(leftAt, rightAt) || rank.get(left)! - rank.get(right)!;
    if (leftAt === null && rightAt === null) return rank.get(left)! - rank.get(right)!;
    return leftAt === null ? 1 : -1;
  });
}

/**
 * 값을 정할 때 알 수 있던 회차의 기준 달이다. 값을 받는 업체가 처음 넣은 시각의 달이고, 시각을 모르면 개찰 달이다. 회차는 이 달보다 앞선 달에 개찰한 것만 쓴다 —
 * 개찰 달로 정하면 달을 넘겨 개찰한 공고가 투찰한 뒤에 나온 회차를 쓴다. 원본의 투찰 시각이 개찰 뒤로 잘못 적혀 있어도 개찰 달을 넘지 않는다. 넘으면 이 공고의
 * 결과까지 회차로 센다.
 */
export function splitMonthOf(openedMonth: KstMonth, submissions: readonly PastSubmission[]): KstMonth {
  const times = submissions.flatMap((entry) => entry.submittedAt === null ? [] : [entry.submittedAt]);
  if (times.length === 0) return openedMonth;
  const submittedMonth = kstMonthOf(times.reduce((first, time) => Temporal.Instant.compare(time, first) < 0 ? time : first));
  return submittedMonth < openedMonth ? submittedMonth : openedMonth;
}

/**
 * 공고 하나의 나눈 값이다. 기록이 있는 업체는 기록한 칸을 그대로 받고, 나머지는 넣은 순서대로 같은 배정 규칙을 따른다. 자기 모델 값이 없는 업체는 앞으로
 * 넣을 공고처럼 형제의 회차로 값을 만들어 주지 않는다 — 결과에 없고, 낙찰을 견줄 때는 실제로 넣은 값이 경쟁으로 남는다.
 */
export function pastSplitOf(input: {
  readonly notice: PastNotice;
  readonly firms: readonly PastSplitFirm[];
  readonly submissions: readonly PastSubmission[];
  /** 지금은 이 계정의 활성 업체가 아닌 사업장이 이 공고에서 받은 칸이다. 그 값으로 이미 넣었을 수 있어 다시 주지 않는다. */
  readonly reservedCells: readonly number[];
  readonly gainOf: (supplierPartyId: bigint) => SplitGain | null;
}): ReadonlyMap<bigint, PastSplitValue> {
  const { notice, firms, submissions } = input;
  const bidders = new Set(notice.accountParties);
  const entered = firms.filter((firm) => bidders.has(firm.supplierPartyId));
  const parties = new Map(entered.map((firm) => [firm.registeredBusinessId, firm.supplierPartyId]));
  const amountOf = (cell: number) => positionAmount(notice.baseAmount, LEARNED_PICK_FLOOR_RATE as BidRate, multipleText(cell)).amount;
  const planned = planValueSplit({
    turn: submissionTurn(notice.auctionAttemptId, entered, notice.accountParties.map((supplierPartyId) => ({
      supplierPartyId,
      submittedAt: submissions.find((entry) => entry.supplierPartyId === supplierPartyId)?.submittedAt ?? null,
    }))),
    unassigned: entered.flatMap((firm) => firm.recorded === null && (firm.ownCell !== null || firm.carriedCell !== null) ? [firm] : []),
    firstBusinessId: entered.find((firm) => firm.recorded?.sequence === 1)?.registeredBusinessId ?? null,
    // 넣지 않은 업체의 기록도 이 계정이 이미 받은 값이다. 앞으로 넣을 공고처럼 비워 둔다.
    takenCells: [
      ...firms.flatMap((firm) => {
        const cell = firm.recorded?.cell ?? (bidders.has(firm.supplierPartyId) ? null : firm.carriedCell);
        return cell === null ? [] : [cell];
      }),
      ...input.reservedCells,
    ],
    // 전국 규칙은 마감 전 참여 수로 정한다. 지난 공고에서는 그때 보인 참여 수를 알 수 없어 쓰지 않는다.
    ruleCells: [],
    amountOf,
    gainOf: (registeredBusinessId) => {
      const party = parties.get(registeredBusinessId);
      return party === undefined ? null : input.gainOf(party);
    },
  });
  const cells = new Map<bigint, number>(entered.flatMap((firm) => firm.recorded === null ? [] : [[firm.supplierPartyId, firm.recorded.cell]]));
  for (const plan of planned) cells.set(parties.get(plan.registeredBusinessId)!, plan.cell);
  const winner = pastWinnerOf(notice, new Map([...cells].map(([party, cell]) => [party, amountOf(cell)])));
  return new Map([...cells].map(([party, cell]) => [party, { cell, won: party === winner }]));
}

/**
 * 나눈 값을 함께 넣었을 때 낙찰인 계정 업체다. 없으면 null이다. `amounts`에 있는 업체의 실제 투찰은 빼고 그 금액으로 바꿔 견준다. 재생 성적의 식(하한 위 값
 * 가운데 가장 낮으면 낙찰, 다른 업체와 같은 값이면 낙찰로 셈)과 같고, 나눗셈 없이 정수로 견준다. 나눈 금액은 서로 달라 낙찰은 많아야 한 곳이다.
 */
export function pastWinnerOf(notice: Pick<PastNotice, "baseAmount" | "plannedAmount" | "bids">, amounts: ReadonlyMap<bigint, string>): bigint | null {
  const base = scaled(notice.baseAmount.amount, 2);
  const planned = scaled(notice.plannedAmount.amount, 2);
  const floor = scaled(LEARNED_PICK_FLOOR_RATE, 3);
  let winner: { readonly party: bigint; readonly amount: bigint } | null = null;
  for (const [party, text] of amounts) {
    const amount = scaled(text, 2);
    // 하한선은 예정가격 × 하한율이다.
    if (amount * 100_000n < planned * floor) continue;
    if (winner === null || amount < winner.amount) winner = { party, amount };
  }
  if (winner === null) return null;
  const unit = 10n ** BigInt(FLOOR_RELATIVE_RATIO_SCALE);
  for (const bid of notice.bids) {
    if (bid.supplierPartyId !== null && amounts.has(bid.supplierPartyId)) continue;
    const ratio = scaled(bid.ratio, FLOOR_RELATIVE_RATIO_SCALE);
    const aboveFloor = ratio * base >= planned * unit;
    if (aboveFloor && ratio * base * floor < winner.amount * unit * 100_000n) return null;
  }
  return winner.party;
}
