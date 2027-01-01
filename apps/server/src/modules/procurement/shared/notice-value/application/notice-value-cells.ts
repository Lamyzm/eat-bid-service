/**
 * @module 책임: 공고 하나에 사업장마다 받을 값 칸의 규칙 — 이용권을 먼저 보는 문(하한 88%·이용권 없음), 사업장 값 칸(확장과 같은 `AccountValues`), 공고의 전국 규칙 값, 표 한 칸에 보일 값(`summary`) — 을 소유한다. 넣을 공고 보이는 쪽 값과 공고 상세 개찰 전 값이 같은 칸을
 * 내도록 공용 자리에 둔다(PDR-0038 결정 4, #1246·#1245).
 *
 * 값 자체는 고르지 않는다. 값 고르는 순서는 확장과 같아야 해서 `shared/value-split`이 소유하고, 여기서는 그 앞의 문과 뒤의 묶음만 정한다.
 * 화면은 이 칸을 그대로 그리고 다시 판정하지 않는다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import { isOutOfSeat, type AuctionAmountAccess } from "../../../../entitlement/application/auction-amount-access";
import type { BidPositionResult } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { fewBidsOf, type BidBoardCellRecord } from "../../../application/bid-board-cells";
import { ruleValueOf, type AccountValueRecord, type BusinessValueRecord } from "../../../application/decide-business-value";
import type { LearnedPickDecision, WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";

/** 칸을 고르는 데 쓰는 공고 재료다. 공고 번호·기초금액·하한율만 본다. */
export interface NoticeCellAuction {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money | null;
  readonly floorRate: BidRate | null;
}

/**
 * 값을 고른 사업장 칸이다. 자리 밖 공고는 `not-offered`로 답한다. 공개 계약에 넣을 공고 칸의 `out-of-area`가 없고, 강한 검사를 하는 옛 화면이 새 상태를
 * 거부하기 때문이다(ADR 0153 결정 4). 넣을 공고 칸과 같은 꼴이라 첫 품목 까닭을 같은 조립(`withFirstItems`)으로 붙인다.
 */
export type NoticeBusinessCellRecord = Exclude<BidBoardCellRecord, { readonly kind: "out-of-area" }>;

/** 응답의 사업장 칸이다. 하한율이 값을 내는 하한율이 아닌 공고는 칸을 고르지 않고 공고 전체가 `floor-rate-excluded`다. */
export type NoticeValueCellRecord = NoticeBusinessCellRecord | { readonly kind: "floor-rate-excluded" };

type ValueRecord = Extract<BusinessValueRecord, { readonly kind: "value" }>;
type Position = ValueRecord["position"];

/** 값이 없는 까닭이다. 공개 계약 `NOTICE_VALUE_ABSENT_REASONS`와 같다. */
export type NoticeValueAbsentReason = "floor-rate-excluded" | "no-pass" | "not-computed" | "not-offered" | "not-opened";

/** 공고 하나의 전국 규칙 1순위 값이다. 장부에 남길 때 쓰려고 고른 값 칸(`record`)을 함께 둔다. */
export type NoticeNationalRecord =
  | { readonly kind: "value"; readonly position: Position; readonly record: ValueRecord }
  | { readonly kind: Exclude<NoticeValueAbsentReason, "not-opened"> };

export type NoticeValueSummaryRecord =
  | { readonly kind: "business"; readonly position: Position }
  | { readonly kind: "business-range"; readonly low: Position; readonly high: Position }
  | { readonly kind: "national"; readonly position: Position }
  | { readonly kind: "none"; readonly reason: NoticeValueAbsentReason };

/**
 * 하한율을 관측했는데 값을 내는 하한율(90%)이 아닌 공고다(지금은 88%). 이용권과 상관없이 값을 내지 않는 공개 정책이라(ADR 0089 결정 7) 이용권
 * 문보다 앞선다. 그 공고는 칸을 고르지 않고 `floor-rate-excluded`로 말한다 — 90% 공고에서 규칙이 서지 않는 `not-offered`와 섞이면 화면이 88%의
 * `–`와 "이 공고는 참여가 적어 값이 없다"를 가르지 못한다(#1246 필수 6). 하한율을 모르면 단정하지 않는다(AGENTS 3).
 */
export function floorRateExcluded(auction: Pick<NoticeCellAuction, "floorRate">): boolean {
  return auction.floorRate !== null && auction.floorRate !== LEARNED_PICK_FLOOR_RATE;
}

/**
 * 값보다 먼저 보는 이용권 문이다(#1246 결정 E5).
 * 1. 계정 이용권이 없으면 기초금액 확인보다 먼저 `no-pass`다. `businessValueFor`는 기초금액이 없으면 이용권보다 먼저 `not-computed`를 돌려주는데,
 *    그 순서를 따르면 이용권 없는 계정에 "값이 곧 온다"와 "이용권이 없다"가 섞여 값 유무가 드러난다.
 * 2. 이용권 판정이 실패(`unavailable`)하면 `no-pass`로 말하지 않는다 — 거짓이다. 그 칸은 값 고르기가 `not-computed`로 닫는다.
 */
function passGateOf(access: AuctionAmountAccess | null): { readonly kind: "no-pass" } | null {
  if (access !== null && access.kind === "withheld" && (access.reason === "no-seat" || access.reason === "other-workspace")) return { kind: "no-pass" };
  return null;
}

/**
 * 사업장 하나의 칸이다. 하한율이 값을 내는 하한율인 공고에만 부른다(`floorRateExcluded`가 거짓). 이용권 문을 지나면 확장과 같은 값 고르기이고,
 * 전국 규칙 값이면 기록이 적어 물러선 까닭을 붙인다(첫 품목은 줄 조립이 붙인다).
 */
export function noticeCellFor(input: {
  readonly business: Pick<WorkspaceBusinessRecord, "supplierPartyId">;
  readonly access: AuctionAmountAccess | null;
  readonly learned: LearnedPickDecision;
  /** 이 사업장이 이 공고에서 받을 값이다(`AccountValues`). */
  readonly value: AccountValueRecord;
}): NoticeBusinessCellRecord {
  const gate = passGateOf(input.access);
  if (gate !== null) return gate;
  const { value } = input;
  if (value.kind !== "value") return value;
  return { kind: "value", value, nationalReason: value.method === "national-rule" ? fewBidsOf(input.business, input.learned) : null };
}

/**
 * 공고의 전국 규칙 값이다. 업체를 보지 않으므로 사업장 없는 계정도 받는다. 하한율 문, 이용권 문, 자리 문은 사업장 칸과 같고, 문을 지나면 기초금액이 있고
 * 이용권이 확인된 공고에서 규칙 1순위다. 참여 수를 관측하지 못했으면 `not-computed`, 참여 수가 규칙 아래면 `not-offered`다(`ruleValueOf`).
 */
export function nationalValueFor(auction: NoticeCellAuction, access: AuctionAmountAccess | null, rule: BidPositionResult | null): NoticeNationalRecord {
  if (floorRateExcluded(auction)) return { kind: "floor-rate-excluded" };
  const gate = passGateOf(access);
  if (gate !== null) return gate;
  if (isOutOfSeat(access)) return { kind: "not-offered" };
  if (auction.baseAmount === null || access === null || access.kind !== "granted") return { kind: "not-computed" };
  const value = ruleValueOf(rule);
  return value.kind === "value" ? { kind: "value", position: value.position, record: value } : value;
}

/**
 * 표 한 칸에 보일 값이다(#1246 필수 1).
 * - 값이 있는 사업장 칸 가운데 하나라도 자기 값(전국 규칙이 아닌 값)이면 전국 규칙 칸까지 포함한 값들이 하나면 `business`, 여럿이면
 *   `business-range`다. 전국 규칙 칸을 빼면 기록 없는 사업장이 빠진 범위가 된다. 계산하지 못한 칸은 값에 들지 않고, 그 사실은
 *   같은 응답의 사업장 칸이 `not-computed`로 말한다.
 * - 값이 있는 칸이 모두 같은 전국 규칙 값이면 `national`이다 — 그 값을 `business`로 내면 `전국 값` 표지가 빠진다. 계산하지 못한 칸이 하나라도 있으면
 *   `national`이 아니라 `not-computed`다. 그 사업장에 자기 값이 있을 수 있어 "모두 전국 값"이라고 말할 수 없다(#1323).
 *   열지 않은 칸이 섞였으면 `business`다. 그 사업장의 값이 전국 값인지 모른다. 사업장끼리 나눠 서로 다른 전국 규칙 값을 받았으면(ADR 0142) 하나로 줄이지 않고 `business-range`다.
 * - 사업장 칸이 없으면(사업장 없는 계정, 고른 사업장 없음) 공고의 전국 값이다.
 * - 값이 하나도 없으면 까닭이다. 이용권 없음이 앞서고(계정 하나의 사실), 칸들의 까닭이 하나면 그것, 섞이면 `not-computed`(기다리면 오는 칸이
 *   있다)다. 하한율이 값을 내는 하한율이 아닌 공고는 모든 칸이 `floor-rate-excluded`라 그것이 된다.
 */
export function summaryOf(cells: readonly NoticeValueCellRecord[], national: NoticeNationalRecord): NoticeValueSummaryRecord {
  const values = cells.flatMap((cell) => (cell.kind === "value" ? [cell.value] : []));
  const sorted = [...values].sort((left, right) => compareRate(left.position, right.position));
  const low = sorted[0];
  const high = sorted.at(-1);
  if (low !== undefined && high !== undefined) {
    if (values.every((value) => value.method === "national-rule")) {
      if (cells.some((cell) => cell.kind === "not-computed")) return { kind: "none", reason: "not-computed" };
      if (compareRate(low.position, high.position) === 0 && !cells.some((cell) => cell.kind === "not-opened")) return { kind: "national", position: low.position };
    }
    return compareRate(low.position, high.position) === 0
      ? { kind: "business", position: low.position }
      : { kind: "business-range", low: low.position, high: high.position };
  }
  if (cells.length === 0) return national.kind === "value" ? { kind: "national", position: national.position } : { kind: "none", reason: national.kind };
  const reasons = cells.flatMap((cell) => (cell.kind === "value" ? [] : [cell.kind]));
  if (reasons.includes("no-pass")) return { kind: "none", reason: "no-pass" };
  const [first] = reasons;
  return { kind: "none", reason: first !== undefined && reasons.every((reason) => reason === first) ? first : "not-computed" };
}

function compareRate(left: Position, right: Position): number {
  const a = scaled(left.baseRelativeRate);
  const b = scaled(right.baseRelativeRate);
  return a === b ? 0 : a < b ? -1 : 1;
}

function scaled(rate: string): bigint {
  const [whole, fraction = ""] = rate.split(".");
  return BigInt(`${whole}${fraction.padEnd(4, "0").slice(0, 4)}`);
}
