/**
 * @module 책임: 등록 사업장 하나가 공고 하나에 받을 값 한 칸(학습 맞춤 → 이번 달 맞춤 → 전국 규칙, 또는 값을 못 내는 까닭)을 고르는
 * 순서와 그 칸이 화면 장부에 남길 줄을 소유한다(#533, #747, ADR 0076 결정 6, ADR 0089 결정 1·4·7).
 *
 * 넣을 공고 화면과 확장 패널이 이 한 곳의 결과를 그대로 그린다. 두 화면이 순서를 따로 가지면 같은 사업장이 같은 공고에서 다른 값을
 * 보고, 어느 값을 넣어야 할지 모른다(#530에서 실제로 갈렸다). 값 자체는 고르지 않는다 — 학습 칸·집 안 조율 값·규칙 자리는 이미 있는
 * 규칙이 만들고, 여기서는 어느 것을 낼지만 정한다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import type { AuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import type { BidPositionNotApplicableReason, BidPositionResult } from "../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import type { MarketPickPosition } from "../domain/market-position-pick";
import { learnedDisplayEntry, ruleDisplayEntry, type BidDisplayEntry } from "./bid-display-ledger";
import { householdPickFor, learnedPickFor, type LearnedFirmCellRecord, type LearnedPickDecision } from "./decide-learned-pick";

type Position = Omit<MarketPickPosition, "order">;

/**
 * 값 칸 하나다. `method`는 실제로 고른 방법이고 `source`는 장부가 그 값을 어느 줄로 남길지 가른다 — 학습 업체의 칸은 업체 줄로,
 * 전국 규칙은 계정 줄로 남기고, 집 안 조율 값은 남기지 않는다(`bid-display-ledger.ts`의 학습 칸 규칙과 같다).
 */
export type BusinessValueRecord =
  | {
    readonly kind: "value";
    readonly method: "learned" | "market-pick";
    readonly position: Position;
    readonly source: { readonly kind: "learned-firm"; readonly firm: LearnedFirmCellRecord } | { readonly kind: "household" };
  }
  | { readonly kind: "value"; readonly method: "national-rule"; readonly position: Position; readonly source: { readonly kind: "rule" } }
  | { readonly kind: "no-pass" }
  | { readonly kind: "not-computed" }
  | { readonly kind: "not-offered" };

/** 계정의 활성 등록 사업장 하나다. `order`는 등록 순서(1부터)이고 전국 규칙 자리가 이 순서를 따른다. */
export interface BusinessValueTarget {
  readonly supplierPartyId: bigint | null;
  readonly order: number;
}

export interface BusinessValueInput {
  readonly auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money | null; readonly floorRate: BidRate | null };
  readonly business: BusinessValueTarget;
  /** 기초금액이 없어 배정을 묻지 않았으면 null이다. */
  readonly access: AuctionAmountAccess | null;
  readonly learned: LearnedPickDecision;
  /** 기초금액이 없으면 null이다. */
  readonly rule: BidPositionResult | null;
}

/** 규칙이 서지 않은 까닭을 화면의 두 갈래로 옮긴다. 관측을 기다리는 까닭은 계산 전, 규칙 밖의 공고는 내지 않는 값이다. */
const RULE_REASON: Record<BidPositionNotApplicableReason, "not-computed" | "not-offered"> = {
  "participation-unobserved": "not-computed",
  "participation-below-rule": "not-offered",
  "floor-rate-unobserved": "not-computed",
  "floor-rate-outside-rule": "not-offered",
};

/**
 * 순서가 결정이다.
 * 0. eatbid는 하한 90% 공고에만 값을 낸다. 하한율을 관측했는데 90%가 아니면(지금은 88%) 이용권·기초금액과 상관없이 드리지 않는
 *    값이다(ADR 0089 결정 1·7). 전국 규칙 표의 88% 칸은 복기의 "이 값이었다면"용이라 고객 값으로 내지 않는다(#747) — 이 줄이
 *    없으면 4번이 88% 공고에 규칙 값을 냈다.
 * 1. 기초금액이 없으면 어느 방법도 금액을 만들 수 없다 — 이용권과 무관하게 기다리면 오는 값이다.
 * 2. 금액은 이용권이 있는 계정에만 나간다(ADR 0089 결정 1). 판정 실패(`unavailable`)는 이용권 없음이라 말하지 않는다 — 거짓이다.
 * 3. 학습 업체면 학습 값, 없으면 그 업체의 이번 달 맞춤 한 장이다. 학습 업체가 아닌 사업장은 집 안 조율 맞춤이다.
 * 4. 그래도 없으면(기록이 맞춤 문턱 아래, 원본 업체와 아직 안 이어진 번호, 하한율 미관측) 전국 규칙의 등록 순서 자리다(#497). 규칙은
 *    업체를 보지 않으므로 기록 없는 업체도 받는다 — 업체 연결 여부로 값을 닫지 않는다(#533 ④).
 */
export function businessValueFor(input: BusinessValueInput): BusinessValueRecord {
  const { auction, business, access, learned } = input;
  const { baseAmount, floorRate } = auction;
  if (floorRate !== null && floorRate !== LEARNED_PICK_FLOOR_RATE) return { kind: "not-offered" };
  if (baseAmount === null) return { kind: "not-computed" };
  if (access === null || access.kind !== "granted") {
    return access !== null && (access.reason === "no-seat" || access.reason === "other-workspace")
      ? { kind: "no-pass" }
      : { kind: "not-computed" };
  }
  const supplierPartyId = business.supplierPartyId;
  if (floorRate === LEARNED_PICK_FLOOR_RATE && learned.kind === "on" && supplierPartyId !== null) {
    const target = { auctionAttemptId: auction.auctionAttemptId, baseAmount, floorRate };
    if (supplierPartyId === learned.supplierPartyId) {
      const firm = learnedPickFor(learned, target)?.firm ?? null;
      if (firm !== null && firm.state !== "not-applicable") {
        return {
          kind: "value",
          method: firm.state === "learned" ? "learned" : "market-pick",
          position: firm.position,
          source: { kind: "learned-firm", firm },
        };
      }
    } else {
      const household = householdPickFor(learned, target, supplierPartyId);
      if (household !== null && household.state !== "not-applicable") {
        return { kind: "value", method: "market-pick", position: household.position, source: { kind: "household" } };
      }
    }
  }
  return ruleValueOf(input.rule, business.order);
}

function ruleValueOf(rule: BidPositionResult | null, order: number): BusinessValueRecord {
  if (rule === null) return { kind: "not-computed" };
  if (rule.state !== "applicable") {
    const [first] = rule.reasons;
    return { kind: first === undefined ? "not-computed" : RULE_REASON[first] };
  }
  const position = rule.positions.find((entry) => entry.order === order);
  // 규칙은 섰지만 이 순번 자리가 없다. 기다려도 오지 않는 값이라 계산 전이 아니다.
  if (position === undefined) return { kind: "not-offered" };
  return {
    kind: "value",
    method: "national-rule",
    position: { amount: position.amount, baseRelativeRate: position.baseRelativeRate },
    source: { kind: "rule" },
  };
}

/**
 * 사업장 값 칸들이 화면 장부에 남길 줄이다(ADR 0068). 보인 방법만 남긴다 — 학습 업체 칸은 학습 칸과 같은 줄, 전국 규칙은 규칙 줄,
 * 집 안 조율 값은 남기지 않는다. 같은 공고·방법·판·금액은 장부에서 한 줄이라, 넣을 공고와 확장이 같은 값을 보이면 한 줄로 합쳐진다.
 */
export function businessValueLedgerEntries(
  auction: { readonly auctionAttemptId: bigint; readonly floorRate: BidRate | null },
  learned: LearnedPickDecision,
  rule: BidPositionResult | null,
  values: readonly BusinessValueRecord[],
): readonly BidDisplayEntry[] {
  const { auctionAttemptId, floorRate } = auction;
  if (floorRate === null) return [];
  const entries: BidDisplayEntry[] = [];
  for (const value of values) {
    if (value.kind !== "value") continue;
    if (value.source.kind === "learned-firm") {
      const entry = learnedDisplayEntry(auctionAttemptId, floorRate, learned, value.source.firm);
      if (entry !== null) entries.push(entry);
    }
  }
  // 규칙 줄은 계정 줄 하나다. 사업장 여럿이 규칙 자리를 받아도 화면은 규칙 1·2번을 보인 것이라 한 번만 남긴다.
  if (values.some((value) => value.kind === "value" && value.source.kind === "rule")) {
    const entry = ruleDisplayEntry(auctionAttemptId, floorRate, rule);
    if (entry !== null) entries.push(entry);
  }
  return entries;
}
