/**
 * @module 책임: 정한 배수 칸을 배정 기록(방법·판·근거·금액)으로, 배정 기록을 화면 값 칸과 화면 장부 줄로 바꾸는 일을 소유한다(ADR 0142).
 */
import { canonicalDecimal, type BaseRelativeBidRate, type BidRate, type Money } from "@eatbid/domain";

import type { BidDisplayEntry } from "../../../application/bid-display-ledger";
import { businessValueLedgerEntries, type BusinessValueRecord } from "../../../application/decide-business-value";
import type { WorkspaceBusinessRecord, WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { BID_POSITION_RULE, positionAmount, positionBaseRelativeRate, scaled, type BidPositionResult } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { VALUE_SPLIT_RULE_VERSION, type PlannedSplit } from "../domain/plan-value-split";
import { WIN_RATIO_DIGITS, type SplitGain } from "../domain/split-gain";
import type { SplitExpectation, ValueSplitAssignment } from "./value-split-store";

/** 기초금액 대비 %를 하한 기준 배수 칸으로 되돌린다. 값은 모두 `하한율 × 칸`으로 만들었으므로 나누어떨어지고, 아니면 다른 식의 값이다. */
export function cellOf(rate: BaseRelativeBidRate, floorRate: BidRate): number {
  const product = scaled(rate, 4) * 1000n;
  const floor = scaled(floorRate, 3);
  if (product % floor !== 0n) throw new RangeError("값이 하한율 배수의 0.0001 칸 위에 있지 않다");
  return Number(product / floor);
}

/**
 * 받은 값과 첫 값의 기대 낙찰이다. 이 사업장 업체의 지난 회차로만 센다 — 형제 업체의 회차로 대신하면 그 업체의 기대가 아니다. 회차가 모자라면 비워 둔다.
 * `cells`는 지금 함께 나가는 값까지 든 이 계정의 칸 전부다.
 */
export function expectationOf(
  gain: SplitGain | null,
  cell: number,
  cells: readonly number[],
  own: BusinessValueRecord,
  target: { readonly floorRate: BidRate; readonly rule: BidPositionResult | null },
): SplitExpectation {
  const firstRule = target.rule?.state === "applicable" ? target.rule.positions[0] : undefined;
  const firstRate = own.kind === "value" ? own.position.baseRelativeRate : firstRule?.baseRelativeRate;
  const firstCell = firstRate === undefined ? null : cellOf(firstRate, target.floorRate);
  const ratioOf = (value: number | null | undefined) => value === null || value === undefined ? null : canonicalDecimal(value.toFixed(WIN_RATIO_DIGITS), WIN_RATIO_DIGITS);
  return {
    winRatio: ratioOf(gain?.winRatio(cell, cells)),
    firstCell,
    firstWinRatio: ratioOf(firstCell === null ? null : gain?.winRatio(firstCell, [])),
    roundCount: gain?.roundCount ?? null,
  };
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
  readonly expectation: SplitExpectation;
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
    expectation: input.expectation,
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

/** 화면 값과 장부 줄을 만드는 데 보는 배정의 조각이다. 계정마다 나눈 배정(`split-1`)과 사업자번호마다의 번호(`split-2`)가 함께 쓴다. */
type AssignedCell = Pick<
  ValueSplitAssignment,
  "auctionAttemptId" | "floorRate" | "cell" | "amount" | "reason" | "method" | "methodVersion" | "basisPeriod" | "basisObservedThrough" | "basisCount"
>;

/** 배정을 화면 값으로 바꾼다. 금액과 %는 배정할 때와 같은 식으로 만든다. */
export function assignedValueOf(assignment: AssignedCell, supplierPartyId: bigint | null): BusinessValueRecord {
  const multiple = multipleText(assignment.cell);
  const baseRelativeRate = positionBaseRelativeRate(assignment.floorRate, multiple);
  return {
    kind: "value",
    method: assignment.method,
    position: { amount: assignment.amount, baseRelativeRate },
    source: {
      kind: "assigned",
      methodVersion: assignment.methodVersion,
      entry: ledgerEntryOf(assignment, supplierPartyId, baseRelativeRate),
    },
  };
}

/**
 * 화면 장부 줄이다. 전국 규칙 1순위 그대로인 값은 지금처럼 계정 줄이고, 자기 기록이나 형제 사업장의 기록으로 고른 값은 업체 줄이다. 나눈 전국 규칙 값과
 * 업체로 이어지지 않은 사업장의 나눈 값은 줄을 남기지 않는다 — 장부를 읽는 복기와 마감 뒤 상세는 전국 규칙 줄을 계정 전체에 보인 값으로 읽는다. 그 값은
 * 배정 기록에 있다.
 */
function ledgerEntryOf(assignment: AssignedCell, supplierPartyId: bigint | null, rate: BaseRelativeBidRate): BidDisplayEntry | null {
  const plainRule = assignment.method === "national-rule" && assignment.reason === "own";
  if (!plainRule && (supplierPartyId === null || assignment.method === "national-rule")) return null;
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
