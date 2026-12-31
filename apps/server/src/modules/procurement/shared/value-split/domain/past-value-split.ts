/**
 * @module 책임: 개찰이 끝난 공고 하나에서 함께 넣은 사업장마다 `eatbid 추천`의 칸과, 그 값들을 함께 넣었을 때 누가 낙찰인지를 정하는 순수 규칙을
 * 소유한다(ADR 0148 결정 9). 번호를 받았으면 그 칸이고, 받지 않았으면 재생 성적의 K2 목록으로 앞으로 넣을 공고와 같은 규칙(`planTickets`)을 부른다.
 * 읽기와 보관은 모른다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import { positionAmount, scaled } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { FLOOR_RELATIVE_RATIO_SCALE, multipleText, type FloorRelativeRatio } from "../../../domain/market-position-pick";
import { planTickets, TICKET_RULE_VERSION } from "./plan-tickets";
import { byBidCount, byNumber } from "./ticket-order";

/**
 * 지난 공고의 값을 정한 규칙의 판이다. 번호표 규칙이 바뀌면 함께 바뀌고, 낙찰 판정처럼 지난 공고에만 있는 규칙을 바꾸면 앞 이름을 올린다(AGENTS 7).
 */
export const PAST_SPLIT_RULE_VERSION = `past-${TICKET_RULE_VERSION}`;

/** 재생 성적이 업체 하나에 이 공고에서 낸 K2다. 업체가 실제로 넣은 공고에만 있다. */
export interface PastOwnValue {
  readonly cell: number;
  /** 다른 사업장은 실제로 넣은 값 그대로 두고 이 값만 넣었을 때의 낙찰 여부다. */
  readonly won: boolean;
}

/** 이 공고에서 받은 번호다. */
export interface PastTicket {
  readonly cell: number;
  /** 번호의 값을 낸 방식이다. 묶음에 K2가 있는 업체가 없던 공고는 전국 규칙이다. */
  readonly modelId: "k2" | "national";
}

/** 묶음의 업체 하나가 이 공고에서 값을 정할 때 쓰는 재료다. */
export interface PastFirm {
  readonly supplierPartyId: bigint;
  readonly businessNumber: string;
  readonly ticket: PastTicket | null;
  readonly own: PastOwnValue | null;
  /** 첫 칸이 자기 K2인 값 목록이다. 재생 작업이 아직 만들지 않았으면 null이다. */
  readonly cells: readonly number[] | null;
}

/** 이 공고에서 서로 다른 값을 받아야 하는 업체들이다(ADR 0148 결정 4). */
export interface PastGroupRound {
  readonly firms: readonly PastFirm[];
  /** 이 공고에서 이미 나간 칸이다. 묶음에서 빠진 사업장과 넣지 않은 사업장이 받은 칸도 든다. */
  readonly givenCells: readonly number[];
  /** 이 공고에서 처음 나간 번호의 목록을 낸 업체다. 번호가 없거나 전국 규칙이면 null이다. */
  readonly basisSupplierPartyId: bigint | null;
}

export interface PastBid {
  /** 하한 기준 배수다(투찰률 ÷ 하한율 × 예정가격 ÷ 기초금액). */
  readonly ratio: FloorRelativeRatio;
  /** 물은 업체의 투찰이면 그 업체다. 다른 업체면 null이다. */
  readonly supplierPartyId: bigint | null;
}

/** 개찰이 끝난 하한 90% 공고 하나의 사실이다. 마지막 개정본의 것이다. */
export interface PastNotice {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly plannedAmount: Money;
  /** 물은 업체 가운데 이 개정본에 투찰 줄이 있는 업체다. */
  readonly enteredParties: readonly bigint[];
  /** 견줄 수 있는 투찰 전부다(투찰률 순). */
  readonly bids: readonly PastBid[];
}

export interface PastSplitValue extends PastTicket {
  readonly won: boolean;
  /** 개찰 전에 받은 번호의 값인가. 아니면 재생 성적의 K2로 다시 정한 값이다. */
  readonly ticketed: boolean;
}

export interface PastRoundValues {
  /** 값이 있는 업체만 든다. 없는 업체는 `계산 전`이고, 낙찰을 견줄 때는 실제로 넣은 값이 경쟁으로 남는다. */
  readonly values: ReadonlyMap<bigint, PastSplitValue>;
  /** 값 목록을 아직 만들지 않아 `계산 전`으로 둔 업체가 있으면 false다. 목록이 생기면 답이 바뀐다. */
  readonly settled: boolean;
}

/**
 * 공고 하나의 값이다. 묶음마다 칸을 정하고, 낙찰은 물은 업체 모두의 값을 함께 넣은 것으로 한 번만 정한다. 한 계정의 사업장이 두 묶음에 나뉘어 있어도
 * 같은 공고에서 두 곳이 낙찰로 보이지 않는다.
 */
export function pastValuesOf(input: {
  readonly notice: PastNotice;
  readonly groups: readonly PastGroupRound[];
  /** 공고가 올라온 달 앞 1년에 이 공고의 지역·품목에 넣은 횟수다. */
  readonly bidCountOf: (supplierPartyId: bigint) => number;
}): PastRoundValues {
  const { notice, groups, bidCountOf } = input;
  const entered = new Set(notice.enteredParties);
  const amountOf = (cell: number) => positionAmount(notice.baseAmount, LEARNED_PICK_FLOOR_RATE as BidRate, multipleText(cell)).amount;
  const given = groups.map((group) => cellsOf({ auctionAttemptId: notice.auctionAttemptId, group, entered, bidCountOf, amountOf }));
  const cells = new Map(given.flatMap((round) => [...round.cells]));
  // 두 묶음의 값이 같은 금액이면 앞선 업체가 낙찰이다. 어느 계정에서 물어도 같은 업체가 앞서게 사업자번호로 세운다.
  const valued = groups.flatMap((group) => group.firms).filter((firm) => cells.has(firm.supplierPartyId)).sort(byNumber);
  const winner = pastWinnerOf(notice, new Map(valued.map(({ supplierPartyId }) => [supplierPartyId, amountOf(cells.get(supplierPartyId)!)])));
  return {
    values: new Map(valued.map(({ supplierPartyId, ticket }) => [supplierPartyId, {
      cell: cells.get(supplierPartyId)!, modelId: ticket?.modelId ?? "k2", won: supplierPartyId === winner, ticketed: ticket !== null,
    }])),
    settled: given.every((round) => round.settled),
  };
}

/**
 * 묶음 하나에서 실제로 넣은 업체마다의 칸이다.
 * 1. 번호를 받았으면 그 칸이다.
 * 2. 받지 않았으면 K2가 있는 업체끼리 많이 넣은 순서대로 받는다. 앞으로 넣을 공고의 차례(결정 5)에서 등록과 이용권 시각만 뺀 것이다. 지난 공고는 대부분
 *    등록하기 전에 올라와, 그 시각까지 쓰면 먼저 등록한 사업장이 모든 공고에서 첫 값을 받는다.
 * 3. 첫 업체는 자기 K2, 다음 업체는 첫 업체의 목록에서 금액이 겹치지 않는 값이다. 이미 나간 번호가 있으면 그 번호의 목록에서 이어 받는다.
 *
 * K2가 없는 업체에는 형제의 목록에서 값을 만들어 주지 않는다. 지난 공고의 값은 그 업체의 K2가 있는 달에만 낸다(결정 9).
 */
function cellsOf(input: {
  readonly auctionAttemptId: bigint;
  readonly group: PastGroupRound;
  readonly entered: ReadonlySet<bigint>;
  readonly bidCountOf: (supplierPartyId: bigint) => number;
  readonly amountOf: (cell: number) => string;
}): { readonly cells: ReadonlyMap<bigint, number>; readonly settled: boolean } {
  const { group, amountOf } = input;
  const entrants = group.firms.filter((firm) => input.entered.has(firm.supplierPartyId));
  const ticketed = entrants.flatMap((firm) => firm.ticket === null ? [] : [[firm.supplierPartyId, firm.ticket.cell] as const]);
  const open = byBidCount(entrants.flatMap((firm) => firm.ticket !== null || firm.own === null
    ? []
    : [{ ...firm, own: firm.own, bidCount: input.bidCountOf(firm.supplierPartyId) }]), input.auctionAttemptId);
  const [first] = open;
  if (first === undefined) return { cells: new Map(ticketed), settled: true };
  const basis = entrants.find((firm) => firm.supplierPartyId === group.basisSupplierPartyId);
  const source = basis?.own != null ? { ...basis, own: basis.own } : first;
  const planned = planTickets({
    seats: open.map(({ businessNumber }) => ({ businessNumber, fixedCell: null })),
    source: { kind: "list", cells: source.cells ?? [source.own.cell], ownerNumber: source.businessNumber },
    takenCells: group.givenCells,
    amountOf,
  });
  // 목록이 없어도 첫 업체의 K2는 안다. 그 밖의 칸은 목록이 있어야 정해지므로, 빈 곳에 임시 값을 놓지 않고 계산 전으로 둔다.
  if (source.cells === null && (open.length > 1 || planned[0]?.cell !== source.own.cell)) return { cells: new Map(ticketed), settled: false };
  const byBusinessNumber = new Map(planned.map((ticket) => [ticket.businessNumber, ticket.cell]));
  return {
    cells: new Map([...ticketed, ...open.flatMap((firm) => {
      const cell = byBusinessNumber.get(firm.businessNumber);
      return cell === undefined ? [] : [[firm.supplierPartyId, cell] as const];
    })]),
    settled: true,
  };
}

/**
 * 값들을 함께 넣었을 때 낙찰인 업체다. 없으면 null이다. `amounts`에 있는 업체의 실제 투찰은 빼고 그 금액으로 바꿔 견준다. 재생 성적의 식(하한 위 값
 * 가운데 가장 낮으면 낙찰, 다른 업체와 같은 값이면 낙찰로 셈)과 같고, 나눗셈 없이 정수로 견준다. 금액이 같으면 앞에 있는 업체 하나만 낙찰이다.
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
