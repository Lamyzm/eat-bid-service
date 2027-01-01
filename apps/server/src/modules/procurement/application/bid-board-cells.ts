/**
 * @module 책임: 넣을 공고 한 줄에서 사업장마다 그리는 값 칸(`include=business-cells`)의 갈래(계정의 자리 밖, 그 밖은 부르는 쪽이 정한 값 칸과 전국
 * 값으로 물러선 까닭)를 정하는 순서를 소유한다(#502·#505, 07 §7.4 (a)·(e), ADR 0153 결정 4).
 *
 * 값 자체는 고르지 않는다. 사업장마다의 값은 확장과 같은 `AccountValues`에서 받고, 여기서는 그 앞의 거름(자리 밖)과 뒤의 까닭만 붙인다. 화면은 이
 * 칸을 그대로 그리고 판정을 다시 하지 않는다.
 */
import { isOutOfSeat, type AuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import { isFirstItem, type BidBoardItemHistory } from "./bid-board-item-history-reader";
import type { AccountValueRecord, BusinessValueRecord } from "./decide-business-value";
import type { LearnedPickDecision, WorkspaceBusinessRecord } from "./decide-learned-pick";

export type BidBoardNationalReason =
  | { readonly kind: "few-bids"; readonly bidCount: number }
  | { readonly kind: "first-item" };

type ValueRecord = Extract<BusinessValueRecord, { readonly kind: "value" }>;

export type BidBoardCellRecord =
  | { readonly kind: "value"; readonly value: ValueRecord; readonly nationalReason: BidBoardNationalReason | null }
  | { readonly kind: "no-pass" }
  | Extract<BusinessValueRecord, { readonly kind: "not-computed" }>
  | { readonly kind: "not-offered" }
  /** 공고를 열어야 정해지는 값이다(ADR 0142). */
  | { readonly kind: "not-opened" }
  /** 공고의 참가제한지역이 이 계정의 자리에 들지 않는다. */
  | { readonly kind: "out-of-area" };

/**
 * 업체 하나의 칸이다. 까닭을 붙일 때 업체를 다시 찾지 않게 칸과 함께 둔다. 업체로 이어지지 않은 번호는 null이다. 운영자 둘러보기는 등록
 * 사업장 없이 업체 하나라 이 꼴만 쓴다(#963).
 */
export interface FirmCellRecord {
  readonly supplierPartyId: bigint | null;
  readonly cell: BidBoardCellRecord;
}

export interface BidBoardBusinessCellRecord extends FirmCellRecord {
  readonly registeredBusinessId: bigint;
}

export interface BidBoardCellInput {
  /** 이 계정이 이 공고의 값을 받는가다. 운영자 둘러보기는 자리를 묻지 않고 받는다고 놓는다. */
  readonly access: AuctionAmountAccess | null;
  /** 값은 업체만 보고 고른다 — 등록 id·등록 순서를 보면 같은 업체가 계정마다 다른 값을 받는다(#827). */
  readonly business: Pick<WorkspaceBusinessRecord, "supplierPartyId">;
  readonly learned: LearnedPickDecision;
  /** 이 사업장이 이 공고에서 받을 값이다. 고객 화면은 `AccountValues`에서, 운영자 둘러보기는 `businessValueFor`에서 온다. */
  readonly value: AccountValueRecord;
}

/**
 * 순서가 결정이다.
 * 1. 계정의 자리에 열리지 않는 공고면 값을 보지 않고 자리 밖이다. 사업장이 전에 넣은 지역으로 넣을 수 있는지를 추측하지 않는다(ADR 0153 결정 1).
 * 2. 그 밖은 확장과 같은 값 칸이다. 전국 규칙 값이면 물러선 까닭을 붙인다.
 */
export function bidBoardCellFor(input: BidBoardCellInput): BidBoardCellRecord {
  const { access, business, value } = input;
  if (isOutOfSeat(access)) return { kind: "out-of-area" };
  if (value.kind !== "value") return value;
  return { kind: "value", value, nationalReason: value.method === "national-rule" ? fewBidsOf(business, input.learned) : null };
}

/**
 * 기록이 적어 물러섰는지다. 업체로 아직 안 이어진 번호는 명단에 한 번도 없는 번호라 넣은 기록 0건이다. 이어진 업체는 그 업체 혼자의 이번 달
 * 맞춤이 직전 석 달 공고 수 문턱에 못 미쳤을 때 그 수를 낸다 — 학습 값(K2)도 같은 기억 창이라 문턱 아래면 둘 다 없다(#502). 다른 까닭으로
 * 물러섰으면 null이다.
 */
export function fewBidsOf(business: Pick<WorkspaceBusinessRecord, "supplierPartyId">, learned: LearnedPickDecision): BidBoardNationalReason | null {
  if (business.supplierPartyId === null) return { kind: "few-bids", bidCount: 0 };
  if (learned.kind !== "on") return null;
  const fallback = learned.fallback;
  if (fallback.kind !== "not-applicable" || fallback.marketRounds === null) return null;
  return fallback.reasons.includes("market-rounds-below-minimum") ? { kind: "few-bids", bidCount: fallback.marketRounds } : null;
}

/** 첫 품목을 물어야 하는 칸이다 — 전국 규칙 값이고 업체로 이어진 사업장만. 품목 이력 reader를 한 번만 부르려고 줄 전체에서 모은다. */
export function firstItemTargets(
  rows: readonly { readonly auctionAttemptId: bigint; readonly cells: readonly FirmCellRecord[] }[],
): { readonly supplierPartyIds: bigint[]; readonly auctionAttemptIds: bigint[] } {
  const suppliers = new Set<bigint>();
  const auctions = new Set<bigint>();
  for (const row of rows) {
    for (const entry of row.cells) {
      if (entry.cell.kind !== "value" || entry.cell.value.method !== "national-rule" || entry.supplierPartyId === null) continue;
      suppliers.add(entry.supplierPartyId);
      auctions.add(row.auctionAttemptId);
    }
  }
  return { supplierPartyIds: [...suppliers], auctionAttemptIds: [...auctions] };
}

/**
 * 첫 품목이면 까닭을 그것으로 바꾼다. 기록이 적은 업체가 늘 넣던 품목이면 `넣은 기록 N건`, 새 품목이면 `이 품목 첫 공고`가 더 정확한 말이라
 * 첫 품목이 앞선다. 모르면(null) 앞의 까닭을 그대로 둔다.
 */
export function withFirstItem<Entry extends FirmCellRecord>(
  entry: Entry,
  auctionAttemptId: bigint,
  history: BidBoardItemHistory,
): Entry {
  const { cell, supplierPartyId } = entry;
  if (cell.kind !== "value" || cell.value.method !== "national-rule" || supplierPartyId === null) return entry;
  if (isFirstItem(history, supplierPartyId, auctionAttemptId) !== true) return entry;
  return { ...entry, cell: { ...cell, nationalReason: { kind: "first-item" } } };
}

/** 장부에 남길 값 칸이다(보인 값만). 값이 없는 칸은 빠진다. */
export function shownValues(cells: readonly FirmCellRecord[]): BusinessValueRecord[] {
  return cells.flatMap((entry) => entry.cell.kind === "value" ? [entry.cell.value] : []);
}
