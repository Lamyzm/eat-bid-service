/**
 * @module 책임: 등록 사업장 하나가 공고 하나에 받을 값 한 칸(그 업체의 학습 맞춤 → 그 업체 혼자의 이번 달 맞춤 → 전국 규칙 1순위, 또는
 * 값을 못 내는 까닭)을 고르는 순서와 그 칸이 화면 장부에 남길 줄을 소유한다(#533, #747, #827, ADR 0076 결정 6, ADR 0089 결정 1·7).
 *
 * 넣을 공고 화면과 확장 패널이 이 한 곳의 결과를 그대로 그린다. 두 화면이 순서를 따로 가지면 같은 사업장이 같은 공고에서 다른 값을
 * 보고, 어느 값을 넣어야 할지 모른다(#530에서 실제로 갈렸다). 값 자체는 고르지 않는다 — 학습 칸·집 안 조율 값·규칙 자리는 이미 있는
 * 규칙이 만들고, 여기서는 어느 것을 낼지만 정한다.
 *
 * 여기서 고르는 값은 사업장 자기 업체의 결정과 공고만 본다. 사업장끼리 겹치지 않게 나누는 일은 `shared/value-split`이 하고, 고객 화면과 확장은 그 결과
 * (`AccountValues`)를 쓴다(ADR 0148·0155).
 */
import type { BidRate, Money } from "@eatbid/domain";

import { isOutOfSeat, type AuctionAmountAccess } from "../../entitlement/application/auction-amount-access";
import type { BidPositionNotApplicableReason, BidPositionResult } from "../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import type { MarketPickPosition } from "../domain/market-position-pick";
import { learnedDisplayEntry, ruleDisplayEntry, type BidDisplayEntry } from "./bid-display-ledger";
import { positionBaseRelativeRate } from "../domain/bid-position-rule";
import { SEGMENT_POSITION_PICK } from "../domain/segment-position-pick-table";
import type { SelectableValueModel } from "../domain/value-model-selection";
import { learnedPickFor, type LearnedFirmCellRecord, type LearnedPickDecision } from "./decide-learned-pick";
import { marketPickFor, type MarketPickDecision } from "./decide-market-pick";
import type { SegmentPickDecision } from "./decide-segment-pick";

type Position = Omit<MarketPickPosition, "order">;

/**
 * 값 칸 하나다. `method`는 실제로 고른 방법이고 `source`는 장부가 그 값을 어느 줄로 남길지 가른다 — 업체의 칸(학습 값이든 그 업체 혼자의
 * 맞춤이든)은 그 업체 줄로, 전국 규칙은 계정 줄로 남긴다(`bid-display-ledger.ts`의 학습 칸 규칙과 같다).
 */
export type BusinessValueRecord =
  | {
    readonly kind: "value";
    readonly method: "learned" | "market-pick";
    readonly position: Position;
    readonly source: { readonly kind: "learned-firm"; readonly firm: LearnedFirmCellRecord; readonly decision: LearnedPickDecision };
  }
  | {
    /** 이번 달 선정이 B0이라 K2 값을 보지 않고 그 업체 혼자의 이번 달 맞춤 한 장을 냈다(ADR 0124). */
    readonly kind: "value";
    readonly method: "market-pick";
    readonly position: Position;
    readonly source: { readonly kind: "selected-market"; readonly decision: OnDecision; readonly marketRounds: number };
  }
  | {
    /**
     * 이번 달 선정이 V6이고 이 공고에 V6 값이 있다(ADR 0124). 공개 wire의 `method`는 옛 확장 zip이 strict enum으로 읽으므로 `market-pick`
     * (업체 자기 기록으로 고른 값)으로 나가고, 정확한 모델은 값 모델 목록 칸(`include=value-models`)이 말한다. 장부에는 `segment-pick`으로 남긴다.
     */
    readonly kind: "value";
    readonly method: "segment-pick";
    readonly position: Position;
    readonly source: { readonly kind: "selected-segment"; readonly decision: OnDecision; readonly segment: PickedSegment };
  }
  | { readonly kind: "value"; readonly method: "national-rule"; readonly position: Position; readonly source: { readonly kind: "rule" } }
  | {
    /**
     * 사업장끼리 나눠 배정한 값이다(ADR 0142·0148). `method`는 배정할 때 그 사업장이 받던 방법이고, 자기 기록이 부족한 사업장이 형제 사업장의
     * 기록으로 고른 값을 받았으면 그 방법이다. 근거와 장부 줄은 배정 기록에서 온다.
     */
    readonly kind: "value";
    readonly method: AssignedValueMethod;
    readonly position: Position;
    readonly source: {
      readonly kind: "assigned";
      /** 배정할 때의 모형이나 규칙 버전이다. 장부 줄을 남기지 않는 값도 옛 확장 칸에 버전을 말해야 한다. */
      readonly methodVersion: string;
      readonly entry: BidDisplayEntry | null;
    };
  }
  | {
    /**
     * 배정하지 않고 낸 업체 값이다(ADR 0148 결정 10). 번호를 주기 전에 본 공고의 값과, 번호 없이 마감된 공고에서 그 업체가 원래 받을 값이다. 배정과
     * 나눈 까닭은 화면이 배정을 "마감 전에 보인 값"으로 읽기 때문이다.
     */
    readonly kind: "value";
    readonly method: Exclude<AssignedValueMethod, "national-rule">;
    readonly position: Position;
    readonly source: { readonly kind: "unassigned"; readonly methodVersion: string; readonly entry: BidDisplayEntry };
  }
  | { readonly kind: "no-pass" }
  /**
   * `readFailed`는 이 업체가 받을 방식을 정할 재료를 읽지 못한 것이다. 공개 응답은 다른 계산 전과 같은 상태로 나가고(다시 부르면 온다), 서버 안에서만
   * 구분한다 — 이 표시가 있는 칸을 장부의 전국 값으로 메우면 다시 다른 방식의 금액이 나간다(`before-opening-values.ts`, #1308).
   */
  | { readonly kind: "not-computed"; readonly readFailed?: true }
  | { readonly kind: "not-offered" };

/**
 * 계정의 사업장이 화면에서 볼 값이다. 한 계정의 사업장끼리 값을 나누면 공고를 열어야 정해지는 값이 있어, 목록에서만 `not-opened`가 더 있다(ADR 0142).
 */
export type AccountValueRecord = BusinessValueRecord | { readonly kind: "not-opened" };

export type AssignedValueMethod = "learned" | "segment-pick" | "market-pick" | "national-rule";

/** 값을 낸 방법이 값 모델 목록의 어느 줄인가다. 전국 규칙은 그 목록에 줄이 없다. */
export const METHOD_MODEL: Readonly<Record<AssignedValueMethod, SelectableValueModel | null>> = {
  learned: "k2",
  "segment-pick": "v6",
  "market-pick": "b0",
  "national-rule": null,
};

/** 계정의 활성 등록 사업장 하나다. 원본 업체로 아직 이어지지 않은 번호는 `supplierPartyId`가 null이다. */
export interface BusinessValueTarget {
  readonly supplierPartyId: bigint | null;
}

export interface BusinessValueInput {
  readonly auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money | null; readonly floorRate: BidRate | null };
  readonly business: BusinessValueTarget;
  /** 이용권과 자리의 판정이다. 묻지 않았으면 null이고, 받는다고 보지 않는다. */
  readonly access: AuctionAmountAccess | null;
  /** 이 사업장 업체의 결정이다(`decisionForBusiness`). 업체로 이어지지 않았으면 `off`다. */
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
 *    없으면 4번이 88% 공고에 규칙 값을 냈다. 계정의 자리에 열리지 않는 공고도 기다린다고 오는 값이 아니라 같은 답이다(ADR 0155 결정 4).
 * 1. 기초금액이 없으면 어느 방법도 금액을 만들 수 없다 — 이용권과 무관하게 기다리면 오는 값이다.
 * 2. 금액은 이용권이 있는 계정에만 나간다(ADR 0089 결정 1). 판정 실패(`unavailable`)는 이용권 없음이라 말하지 않는다 — 거짓이다.
 * 3. 업체로 이어진 사업장은 모두 자기 업체의 학습 값, 없으면 그 업체 혼자의 이번 달 맞춤 한 장이다(#827). 계정마다 값 받는 업체 하나를
 *    고르지 않는다 — 등록한 사업장은 모두 받는다.
 *    그 차례에 필요한 재료(이번 달 선정, 선정 모델의 값, 그 업체의 시장)를 읽지 못했으면 다음 방법으로 넘어가지 않고 닫는다. "값이 없다"를
 *    확인하지 못한 채 넘어가면 고객이 선정과 다른 방식의 금액을 자기 값으로 본다(ADR 0124 읽기 실패 보완, #1308).
 * 4. 그래도 없으면(기록이 맞춤 문턱 아래, 원본 업체와 아직 안 이어진 번호, 하한율 미관측) 전국 규칙 1순위다(#497). 규칙은 업체를 보지
 *    않으므로 기록 없는 업체도 받는다 — 업체 연결 여부로 값을 닫지 않는다(#533 ④). 등록 순서로 자리를 나누지 않는다 — 순서는 계정마다
 *    달라 같은 사업장이 계정마다 다른 값을 받게 된다(#827).
 */
export function businessValueFor(input: BusinessValueInput): BusinessValueRecord {
  const { auction, business, access, learned } = input;
  const { baseAmount, floorRate } = auction;
  if (floorRate !== null && floorRate !== LEARNED_PICK_FLOOR_RATE) return { kind: "not-offered" };
  if (isOutOfSeat(access)) return { kind: "not-offered" };
  if (baseAmount === null) return { kind: "not-computed" };
  if (access === null || access.kind !== "granted") {
    return access !== null && (access.reason === "no-seat" || access.reason === "other-workspace")
      ? { kind: "no-pass" }
      : { kind: "not-computed" };
  }
  if (floorRate === LEARNED_PICK_FLOOR_RATE && learned.kind === "on" && business.supplierPartyId === learned.supplierPartyId) {
    const selected = selectedValueOf(learned, { auctionAttemptId: auction.auctionAttemptId, baseAmount, floorRate });
    if (selected !== null) return selected;
    if (modelIdOf(learned) === "k2" && learned.values === null) return READ_FAILED;
    const firm = learnedPickFor(learned, { auctionAttemptId: auction.auctionAttemptId, baseAmount, floorRate })?.firm ?? null;
    if (firm !== null && firm.state !== "not-applicable") {
      return {
        kind: "value",
        method: firm.state === "learned" ? "learned" : "market-pick",
        position: firm.position,
        source: { kind: "learned-firm", firm, decision: learned },
      };
    }
    // 자기 값이 없는 까닭이 기록 부족이 아니라 업체 시장을 읽지 못한 것이면 전국 규칙으로 가지 않는다.
    if (marketUnread(learned.fallback)) return READ_FAILED;
  }
  return ruleValueOf(input.rule);
}

type OnDecision = Extract<LearnedPickDecision, { kind: "on" }>;
type PickedSegment = {
  readonly window: SegmentPickDecision["window"];
  readonly firmRounds: number;
  readonly multiple: string;
};

export const READ_FAILED: BusinessValueRecord = { kind: "not-computed", readFailed: true };

function marketUnread(fallback: MarketPickDecision): boolean {
  return fallback.kind === "not-applicable" && fallback.reasons.includes("market-data-unavailable");
}

/** 이 업체가 먼저 볼 모델이다. 선정을 읽지 못했으면 null이고, 선정 재료를 주입받지 않은 결정은 처음 차례인 K2다. */
function modelIdOf(decision: OnDecision): SelectableValueModel | null {
  if (decision.models === undefined) return "k2";
  return decision.models?.selection.selection.modelId ?? null;
}

/**
 * 이번 달 선정이 K2가 아니면 그 모델 값을 먼저 낸다(ADR 0124 결정 4). K2면 null을 돌려 지금 차례(K2 → 그 업체 B0)를 그대로 탄다.
 * 선정 모델 값이 이 공고에 없으면(V6 기억 문턱 미달, 새 공고가 계산 전) 그 업체 B0, 그것도 없으면 null로 돌려 호출자가 전국 규칙을 낸다.
 * 선정이나 V6 재료를 읽지 못했으면 물러서지 않고 읽지 못함으로 닫는다. 성적이 없는 업체는 읽기 실패가 아니다 — 선정이 `few-records`로 K2를 답한다.
 */
function selectedValueOf(
  decision: OnDecision,
  auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money; readonly floorRate: BidRate },
): BusinessValueRecord | null {
  const modelId = modelIdOf(decision);
  if (modelId === null) return READ_FAILED;
  if (modelId === "k2") return null;
  if (modelId === "v6") {
    const segment = decision.models?.segment ?? null;
    if (segment === null) return READ_FAILED;
    const picked = segment.kind === "picked"
      ? segment.values.find((value) => value.auctionAttemptId === auction.auctionAttemptId)
      : undefined;
    if (segment.kind === "picked" && picked?.state === "picked") {
      return {
        kind: "value",
        method: "segment-pick",
        position: { amount: picked.amount, baseRelativeRate: positionBaseRelativeRate(auction.floorRate, picked.pick.multiple) },
        source: {
          kind: "selected-segment",
          decision,
          segment: { window: segment.window, firmRounds: segment.firmRounds, multiple: picked.pick.multiple },
        },
      };
    }
  }
  // 닫지 않으면 호출자가 K2 칸으로 넘어가 선정하지 않은 모델의 값을 낸다.
  if (marketUnread(decision.fallback)) return READ_FAILED;
  const market = marketPickFor(decision.fallback, auction);
  return market.state === "applicable"
    ? {
      kind: "value",
      method: "market-pick",
      position: { amount: market.single.amount, baseRelativeRate: market.single.baseRelativeRate },
      source: { kind: "selected-market", decision, marketRounds: market.marketRounds },
    }
    : null;
}

export function ruleValueOf(rule: BidPositionResult | null): BusinessValueRecord {
  if (rule === null) return { kind: "not-computed" };
  if (rule.state !== "applicable") {
    const [first] = rule.reasons;
    return { kind: first === undefined ? "not-computed" : RULE_REASON[first] };
  }
  const position = rule.positions.find((entry) => entry.order === 1);
  // 규칙은 섰지만 1순위 자리가 없다. 기다려도 오지 않는 값이라 계산 전이 아니다.
  if (position === undefined) return { kind: "not-offered" };
  return {
    kind: "value",
    method: "national-rule",
    position: { amount: position.amount, baseRelativeRate: position.baseRelativeRate },
    source: { kind: "rule" },
  };
}

/**
 * 사업장 값 칸들이 화면 장부에 남길 줄이다(ADR 0068). 보인 방법만 남긴다 — 업체 칸은 그 업체 줄(학습 칸과 같은 줄), 전국 규칙은 규칙
 * 줄이다. 같은 공고·업체·방법·판·금액은 장부에서 한 줄이라, 넣을 공고와 확장이 같은 값을 보이면 한 줄로 합쳐진다.
 */
export function businessValueLedgerEntries(
  auction: { readonly auctionAttemptId: bigint; readonly floorRate: BidRate | null },
  rule: BidPositionResult | null,
  values: readonly AccountValueRecord[],
): readonly BidDisplayEntry[] {
  const { auctionAttemptId, floorRate } = auction;
  if (floorRate === null) return [];
  const entries: BidDisplayEntry[] = [];
  for (const value of values) {
    if (value.kind !== "value") continue;
    if ((value.source.kind === "assigned" || value.source.kind === "unassigned") && value.source.entry !== null) entries.push(value.source.entry);
    if (value.source.kind === "learned-firm") {
      const entry = learnedDisplayEntry(auctionAttemptId, floorRate, value.source.decision, value.source.firm);
      if (entry !== null) entries.push(entry);
    }
    // 이번 달 선정으로 낸 값(ADR 0124)도 그 업체 줄이다. B0는 물러선 맞춤과 같은 `market-pick` 줄, V6는 `segment-pick` 줄로 남긴다 — 복기가
    // 보인 값의 모델을 장부 줄로 센다(ADR 0114 결정 6a).
    if (value.source.kind === "selected-market") {
      const { decision, marketRounds } = value.source;
      const { method, window } = decision.fallback;
      entries.push({
        auctionAttemptId,
        supplierPartyId: decision.supplierPartyId,
        method: "market-pick",
        methodVersion: method.version,
        floorRate,
        baseRelativeRates: [value.position.baseRelativeRate],
        singleBaseRelativeRate: value.position.baseRelativeRate,
        basisPeriod: `${window.fromMonth}~${window.throughMonth}`,
        basisObservedThrough: null,
        basisCount: marketRounds,
      });
    }
    if (value.source.kind === "selected-segment") {
      const { decision, segment } = value.source;
      entries.push({
        auctionAttemptId,
        supplierPartyId: decision.supplierPartyId,
        method: "segment-pick",
        methodVersion: SEGMENT_POSITION_PICK.version,
        floorRate,
        baseRelativeRates: [value.position.baseRelativeRate],
        singleBaseRelativeRate: value.position.baseRelativeRate,
        basisPeriod: `${segment.window.fromMonth}~${segment.window.throughMonth}`,
        basisObservedThrough: null,
        basisCount: segment.firmRounds,
      });
    }
  }
  // 규칙 줄은 계정 줄 하나다. 사업장 여럿이 규칙 1순위를 받아도 같은 값이라 한 번만 남긴다.
  if (values.some((value) => value.kind === "value" && value.source.kind === "rule")) {
    const entry = ruleDisplayEntry(auctionAttemptId, floorRate, rule, 1);
    if (entry !== null) entries.push(entry);
  }
  return entries;
}
