/**
 * @module 책임: 공고 하나에서 `값 받기`를 누른 사업장에 새로 남길 배정을 만든다(ADR 0147). 같은 사업자번호가 받은 값을 잇고, 이미 나간 값을 모으고, 고른 값에
 * 방법과 근거를 붙인다. 배정을 읽고 잠그고 쓰는 순서와 화면에 낼 값은 모른다.
 */
import type { WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";
import { positionAmount } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { AREA_VALUE_LIST } from "../domain/area-value-list";
import { planNoticeSplit, type PlannedNoticeSplit } from "../domain/plan-notice-split";
import { amountKey } from "./account-values";
import type { AreaValueList } from "./area-value-lists";
import { atBase, isUnread, lastSequenceOf, type GainOf, type SplitTarget } from "./plan-auction-assignments";
import { cellOf, expectationOf, ownBasisOf, type AssignmentBasis } from "./value-split-record";
import type { AssignmentReason, StoredValueSplitAssignment, ValueSplitAssignment } from "./value-split-store";

export interface NoticePlanInput {
  readonly workspaceId: bigint;
  readonly target: SplitTarget;
  /** 값을 받으려는 사업장이다. 앞에 있을수록 먼저 받는다. */
  readonly asking: readonly WorkspaceBusinessRecord[];
  /** 이 공고에서 이미 나간 배정 전부다. 다른 계정의 배정도 들고, 번호 순이다. */
  readonly issued: readonly StoredValueSplitAssignment[];
  readonly list: AreaValueList;
  readonly gainOf: GainOf;
}

export interface PlannedNotice {
  /** 이 계정이 이 기초금액으로 이미 받은 배정이다. 잠근 뒤에 읽었으면 방금 다른 요청이 받은 것도 든다. */
  readonly received: readonly StoredValueSplitAssignment[];
  readonly added: readonly ValueSplitAssignment[];
  /** 참이면 자기 값을 읽지 못한 사업장이 있어 아무에게도 배정하지 않았다. */
  readonly unread: boolean;
}

interface Decided {
  readonly cell: number;
  readonly reason: AssignmentReason;
  readonly basis: AssignmentBasis;
}

/** 이 기초금액의 값을 이미 받은 사업장은 다시 정하지 않는다. */
export function planNoticeAssignments(input: NoticePlanInput): PlannedNotice {
  const { target, issued, workspaceId, list } = input;
  const current = atBase(issued, target);
  const mine = current.filter((assignment) => assignment.workspaceId === workspaceId);
  const unassigned = input.asking.filter((business) => !mine.some((assignment) => assignment.businessNumber === business.businessNumber));
  const ownOf = (business: WorkspaceBusinessRecord) => target.own.get(business.registeredBusinessId)!;
  // 자기 값을 읽지 못한 채 목록의 값을 주면 그 값이 굳는다.
  if (unassigned.some((business) => isUnread(ownOf(business)))) return { received: mine, added: [], unread: true };

  const receivedBefore = (business: WorkspaceBusinessRecord) => issued.filter((assignment) => assignment.businessNumber === business.businessNumber);
  const myLastOf = (business: WorkspaceBusinessRecord) => receivedBefore(business).filter((assignment) => assignment.workspaceId === workspaceId).at(-1) ?? null;
  const lastOf = (business: WorkspaceBusinessRecord) => myLastOf(business) ?? receivedBefore(business).at(-1) ?? null;

  const amountOf = (cell: number) => amountKey(positionAmount(target.baseAmount, target.floorRate, multipleText(cell)));

  const decided = new Map<bigint, Decided>();
  // 같은 사업자번호는 두 계정에서 같은 값을 받는다. 기초금액이 정정되기 전에 이 계정이 받은 배수가 따로 있으면 그 배수가 먼저다. 그 배수의 새 금액을 다른 사업장이
  // 쥐고 있으면 다른 계정이 받은 값을 이어받는다. 이 계정의 다른 사업장이 이미 같은 금액을 받았을 때만 이어받지 않는다.
  const siblings = new Set(mine.map((assignment) => amountKey(assignment.amount)));
  // 아래에서 값을 고를 때도 이 목록을 쓴다. 따로 세면 비어 있다고 보고 이어받기를 건너뛴 배수를 고를 때 막혀 있다고 본다.
  const takenCells = heldCells(issued, current, new Set(unassigned.map((business) => business.businessNumber)));
  const held = new Set(takenCells.map(amountOf));
  for (const business of unassigned) {
    const theirs = current.find((assignment) => assignment.businessNumber === business.businessNumber);
    const carried = theirs === undefined ? lastOf(business) : myLastOf(business);
    if (carried !== null && carried.cell !== theirs?.cell && !held.has(amountOf(carried.cell))) {
      held.add(amountOf(carried.cell));
      continue;
    }
    if (theirs === undefined || siblings.has(amountKey(theirs.amount))) continue;
    siblings.add(amountKey(theirs.amount));
    decided.set(business.registeredBusinessId, { cell: theirs.cell, reason: "shared", basis: basisOfAssignment(theirs) });
  }

  const waiting = unassigned.filter((business) => !decided.has(business.registeredBusinessId));
  const modelCellOf = (business: WorkspaceBusinessRecord) => {
    const own = ownOf(business);
    return own.kind === "value" && own.method !== "national-rule" ? cellOf(own.position.baseRelativeRate, target.floorRate) : null;
  };
  const basisOf = (plan: PlannedNoticeSplit, business: WorkspaceBusinessRecord): AssignmentBasis => {
    const carried = plan.reason === "carried" ? lastOf(business) : null;
    if (carried !== null) return basisOfAssignment(carried);
    const own = plan.reason === "own" ? ownBasisOf(ownOf(business), target) : null;
    return own ?? { method: "area-list", methodVersion: AREA_VALUE_LIST.version, basisPeriod: list.basisPeriod, basisObservedThrough: null, basisCount: list.noticeCount };
  };
  const planned = new Map(planNoticeSplit({
    waiting: waiting.map((business) => ({
      registeredBusinessId: business.registeredBusinessId, modelCell: modelCellOf(business), carriedCell: lastOf(business)?.cell ?? null,
    })),
    takenCells,
    listCells: list.cells,
    amountOf,
  }).map((plan) => [plan.registeredBusinessId, plan]));
  for (const business of waiting) {
    const plan = planned.get(business.registeredBusinessId);
    if (plan !== undefined) decided.set(business.registeredBusinessId, { ...plan, basis: basisOf(plan, business) });
  }

  const cells = [...current.map((assignment) => assignment.cell), ...[...decided.values()].map((entry) => entry.cell)];
  const last = lastSequenceOf(current);
  const added = unassigned.flatMap((business) => {
    const entry = decided.get(business.registeredBusinessId);
    return entry === undefined ? [] : [{ business, ...entry }];
  }).map(({ business, cell, reason, basis }, index): ValueSplitAssignment => ({
    scope: "notice",
    auctionAttemptId: target.auctionAttemptId,
    registeredBusinessId: business.registeredBusinessId,
    baseAmount: target.baseAmount,
    sequence: last + index + 1,
    floorRate: target.floorRate,
    cell,
    amount: positionAmount(target.baseAmount, target.floorRate, multipleText(cell)),
    reason,
    ...basis,
    basisSupplierPartyId: null,
    expectation: expectationOf(input.gainOf(business.registeredBusinessId), cell, cells, modelCellOf(business) ?? list.cells[0] ?? null),
  }));
  return { received: mine, added, unread: false };
}

/**
 * 새 값이 피해야 할 칸이다: 이 기초금액으로 나간 칸과, 기초금액이 정정되기 전에 받고 아직 다시 받지 않은 사업장의 칸(그 값으로 이미 넣었을 수 있고, 다시
 * 누르면 그대로 돌려준다). 이번에 누른 사업자번호가 전에 받은 칸은 다른 계정에서 받은 것까지 뺀다 — 그 계정은 나중에 누를 때
 * 전 배수가 비어 있으면 그것을, 아니면 이번에 정한 값을 받는다.
 */
function heldCells(
  issued: readonly StoredValueSplitAssignment[],
  current: readonly StoredValueSplitAssignment[],
  askingNumbers: ReadonlySet<string>,
): readonly number[] {
  const holderOf = (assignment: StoredValueSplitAssignment) => `${assignment.workspaceId}:${assignment.businessNumber}`;
  const settled = new Set(current.map(holderOf));
  const earlier = new Map(issued
    .filter((assignment) => !settled.has(holderOf(assignment)) && !askingNumbers.has(assignment.businessNumber))
    .map((assignment) => [holderOf(assignment), assignment.cell]));
  return [...current.map((assignment) => assignment.cell), ...earlier.values()];
}

/** 이어받은 값의 방법과 근거는 처음 받을 때의 것이다. */
function basisOfAssignment({ method, methodVersion, basisPeriod, basisObservedThrough, basisCount }: ValueSplitAssignment): AssignmentBasis {
  return { method, methodVersion, basisPeriod, basisObservedThrough, basisCount };
}
