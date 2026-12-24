/**
 * @module 책임: 정한 배수 칸을 배정 기록(방법·판·근거·금액)으로, 배정 기록을 화면 값 칸과 화면 장부 줄로 바꾸는 일을 소유한다(ADR 0141).
 */
import type { BaseRelativeBidRate, BidRate, Money } from "@eatbid/domain";

import type { BidDisplayEntry } from "../../../application/bid-display-ledger";
import { businessValueLedgerEntries, type BusinessValueRecord } from "../../../application/decide-business-value";
import type { WorkspaceBusinessRecord, WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { BID_POSITION_RULE, positionAmount, positionBaseRelativeRate, type BidPositionResult } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { VALUE_SPLIT_RULE_VERSION, type PlannedSplit } from "../domain/plan-value-split";
import type { ValueSplitAssignment } from "./value-split-store";

/** 기초금액 대비 %를 하한 기준 배수 칸으로 되돌린다. 값은 모두 `하한율 × 칸`으로 만들었으므로 나누어떨어지고, 아니면 다른 식의 값이다. */
export function cellOf(rate: BaseRelativeBidRate, floorRate: BidRate): number {
  const product = scaled(rate, 4) * 1000n;
  const floor = scaled(floorRate, 3);
  if (product % floor !== 0n) throw new RangeError("값이 하한율 배수의 0.0001 칸 위에 있지 않다");
  return Number(product / floor);
}

function scaled(text: string, scale: number): bigint {
  const [integer, fraction = ""] = text.split(".");
  return BigInt(`${integer}${fraction.padEnd(scale, "0")}`);
}

interface AssignmentBasis {
  readonly method: ValueSplitAssignment["method"];
  readonly methodVersion: string;
  readonly basisPeriod: string | null;
  readonly basisObservedThrough: ValueSplitAssignment["basisObservedThrough"];
  readonly basisCount: number | null;
}

export function assignmentOf(input: {
  readonly plan: PlannedSplit;
  readonly sequence: number;
  readonly target: { readonly auctionAttemptId: bigint; readonly baseAmount: Money; readonly floorRate: BidRate; readonly rule: BidPositionResult | null };
  readonly business: WorkspaceBusinessRecord;
  readonly own: BusinessValueRecord;
  readonly basisSupplierPartyId: bigint | null;
  readonly valued: WorkspaceLearnedPick;
}): ValueSplitAssignment {
  const { plan, target } = input;
  return {
    auctionAttemptId: target.auctionAttemptId,
    registeredBusinessId: plan.registeredBusinessId,
    baseAmount: target.baseAmount,
    sequence: input.sequence,
    floorRate: target.floorRate,
    cell: plan.cell,
    amount: positionAmount(target.baseAmount, target.floorRate, multipleText(plan.cell)),
    reason: plan.reason,
    ...basisOf(input),
    basisSupplierPartyId: input.basisSupplierPartyId,
  };
}

/**
 * 방법과 근거다. 자기 기록으로 고른 값이 있는 사업장은 그 방법을 유지한다. 그 값이 아니라 나눈 값을 받았으면 판 뒤에 배정 규칙의 판을 붙여, 모델이 직접
 * 고른 값과 섞어 세지 않게 한다. 자기 값이 없으면 형제 사업장의 회차로 골랐는지, 회차 없이 전국 규칙에서 나눴는지로 방법이 정해진다.
 */
function basisOf(input: Parameters<typeof assignmentOf>[0]): AssignmentBasis {
  const { plan, target, own, valued, basisSupplierPartyId } = input;
  const splitVersion = (version: string) => plan.reason === "own" ? version : `${version}+${VALUE_SPLIT_RULE_VERSION}`;
  const [entry] = businessValueLedgerEntries(target, target.rule, [own]);
  if (own.kind === "value" && entry !== undefined && (own.method !== "national-rule" || basisSupplierPartyId === null)) {
    return {
      method: own.method,
      methodVersion: splitVersion(entry.methodVersion),
      basisPeriod: entry.basisPeriod,
      basisObservedThrough: entry.basisObservedThrough,
      basisCount: entry.basisCount,
    };
  }
  const basis = basisSupplierPartyId === null ? undefined : valued.firms.get(basisSupplierPartyId);
  if (basis?.kind === "on") {
    const { window } = basis.fallback;
    return {
      method: "market-pick",
      methodVersion: splitVersion(MARKET_POSITION_PICK.version),
      basisPeriod: `${window.fromMonth}~${window.throughMonth}`,
      basisObservedThrough: null,
      basisCount: valued.rounds?.get(basisSupplierPartyId!)?.length ?? null,
    };
  }
  return {
    method: "national-rule", methodVersion: splitVersion(BID_POSITION_RULE.version), basisPeriod: null, basisObservedThrough: null, basisCount: null,
  };
}

/** 배정을 화면 값으로 바꾼다. 금액과 %는 배정할 때와 같은 식으로 만든다. `stored`는 기록으로 남은 배정인가다(마감 뒤 미리 보기 계산은 남기지 않는다). */
export function assignedValueOf(assignment: ValueSplitAssignment, supplierPartyId: bigint | null, stored: boolean): BusinessValueRecord {
  const multiple = multipleText(assignment.cell);
  const baseRelativeRate = positionBaseRelativeRate(assignment.floorRate, multiple);
  return {
    kind: "value",
    method: assignment.method,
    position: { amount: assignment.amount, baseRelativeRate },
    source: {
      kind: "assigned",
      stored,
      entry: ledgerEntryOf(assignment, supplierPartyId, baseRelativeRate),
    },
  };
}

/**
 * 화면 장부 줄이다. 전국 규칙 1순위 그대로인 값은 지금처럼 계정 줄이고, 나머지는 업체 줄이다. 업체로 이어지지 않은 사업장이 나눈 값을 받았으면 줄을
 * 남기지 않는다 — 계정 줄로 남기면 계정 전체에 보인 전국 값으로 읽힌다. 그 값은 배정 기록에 있다.
 */
function ledgerEntryOf(assignment: ValueSplitAssignment, supplierPartyId: bigint | null, rate: BaseRelativeBidRate): BidDisplayEntry | null {
  const plainRule = assignment.method === "national-rule" && assignment.reason === "own";
  if (supplierPartyId === null && !plainRule) return null;
  return {
    auctionAttemptId: assignment.auctionAttemptId,
    supplierPartyId: plainRule ? null : supplierPartyId,
    method: assignment.method,
    methodVersion: assignment.methodVersion,
    floorRate: assignment.floorRate,
    baseRelativeRates: [rate],
    singleBaseRelativeRate: assignment.method === "market-pick" || assignment.method === "segment-pick" ? rate : null,
    basisPeriod: assignment.basisPeriod,
    basisObservedThrough: assignment.basisObservedThrough,
    basisCount: assignment.basisCount,
  };
}
