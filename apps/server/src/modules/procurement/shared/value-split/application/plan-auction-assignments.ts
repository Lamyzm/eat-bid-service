/**
 * @module 책임: 공고 하나에서 이미 있는 배정과 이번에 값을 정할 사업장을 맞대어 새로 남길 배정을 만든다(ADR 0142). 배정을 읽고 잠그고 쓰는 순서와
 * 화면에 낼 값은 모른다.
 */
import type { BidRate, Money } from "@eatbid/domain";

import type { BusinessValueRecord } from "../../../application/decide-business-value";
import type { WorkspaceBusinessRecord, WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { positionAmount, type BidPositionResult } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import { planValueSplit, turnOf } from "../domain/plan-value-split";
import { SplitGain } from "../domain/split-gain";
import type { DecideAccountValuesInput } from "./account-value-request";
import { amountKey } from "./account-values";
import { recentBusinessIds, type RecentBidders } from "./recent-bidders";
import { assignmentOf, cellOf, expectationOf } from "./value-split-record";
import type { StoredValueSplitAssignment, ValueSplitAssignment, ValueSplitState } from "./value-split-store";

/** 값을 나눌 수 있는 공고다: 하한 90%, 기초금액 있음, 이용권 있음. */
export interface SplitTarget {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly floorRate: BidRate;
  readonly rule: BidPositionResult | null;
  readonly own: ReadonlyMap<bigint, BusinessValueRecord>;
}

export interface PlannedAuction {
  /** 이 계정의 활성 사업장마다의 배정이다. */
  readonly byBusiness: ReadonlyMap<bigint, ValueSplitAssignment>;
  readonly added: readonly ValueSplitAssignment[];
  /** 참이면 재료를 읽지 못해 배정이 없는 사업장의 값을 정하지 못했다. */
  readonly unread: boolean;
}

export type GainOf = (registeredBusinessId: bigint) => SplitGain | null;

/**
 * 사업장마다 다음 값 계산이다. 이번 달 맞춤과 같은 최소 공고 수를 넘긴 업체만 기준이 된다. 회차는 (개찰 달, 공고 번호) 순으로 더한다 — 연구와 덧셈
 * 순서가 같아야 같은 칸이 이긴다. 요청 하나에서 업체마다 한 번만 만든다.
 */
export function gainsOf(valued: WorkspaceLearnedPick): GainOf {
  const suppliers = new Map(valued.businesses.map((business) => [business.registeredBusinessId, business.supplierPartyId]));
  const known = new Map<bigint, SplitGain>();
  return (registeredBusinessId) => {
    const supplierPartyId = suppliers.get(registeredBusinessId) ?? null;
    const rounds = supplierPartyId === null ? undefined : valued.rounds?.get(supplierPartyId);
    if (supplierPartyId === null || rounds === undefined || rounds.length < MARKET_POSITION_PICK.minimumRounds) return null;
    const existing = known.get(supplierPartyId);
    if (existing !== undefined) return existing;
    const ordered = [...rounds].sort((left, right) =>
      left.openedMonthKst.localeCompare(right.openedMonthKst) || (left.auctionAttemptId < right.auctionAttemptId ? -1 : 1));
    const gain = new SplitGain(ordered, PLANNED_RATIO_DISTRIBUTION);
    known.set(supplierPartyId, gain);
    return gain;
  };
}

export type AssignmentsByAuction = ReadonlyMap<bigint, readonly StoredValueSplitAssignment[]>;

export function byAuctionOf(assignments: readonly StoredValueSplitAssignment[]): AssignmentsByAuction {
  const byAuction = new Map<bigint, StoredValueSplitAssignment[]>();
  for (const assignment of assignments) {
    const known = byAuction.get(assignment.auctionAttemptId);
    if (known === undefined) byAuction.set(assignment.auctionAttemptId, [assignment]);
    else known.push(assignment);
  }
  return byAuction;
}

/**
 * 이 공고에서 값을 정할 사업장이다(등록 순). 열었으면 연 사업장이다. 열지 않은 요청에서는 열었을 때의 값을 미리 알 수 있는 사업장만 정한다: 이 공고에서
 * 이미 받은 배수가 있거나(기초금액 정정), 목록에서 나눌 상대가 없는 계정의 하나뿐인 사업장이다.
 */
function plannedBusinessesOf(input: DecideAccountValuesInput, mine: readonly StoredValueSplitAssignment[]): readonly WorkspaceBusinessRecord[] {
  const { purpose, valued: { businesses } } = input;
  if (purpose.kind === "open") return businesses.filter((business) => purpose.businessIds.includes(business.registeredBusinessId));
  if (purpose.kind === "list" && businesses.length === 1) return businesses;
  return businesses.filter((business) => mine.some((assignment) => assignment.businessNumber === business.businessNumber));
}

/** 이번에 연 사업장 가운데 아직 배정받지 못한 곳이 있는 공고다. */
export function unassignedAuctionIds(opened: readonly WorkspaceBusinessRecord[], targets: readonly SplitTarget[], byAuction: AssignmentsByAuction): readonly bigint[] {
  return targets.flatMap((target) => {
    const assigned = new Set(atBase(byAuction.get(target.auctionAttemptId) ?? [], target).map((assignment) => assignment.businessNumber));
    return opened.every((business) => assigned.has(business.businessNumber)) ? [] : [target.auctionAttemptId];
  });
}

/** 이 기초금액으로 만든 배정이다. 기초금액이 정정되면 금액을 다시 만들어야 해서 앞선 배정과 구분한다. */
function atBase(assignments: readonly StoredValueSplitAssignment[], target: SplitTarget): readonly StoredValueSplitAssignment[] {
  return assignments.filter((assignment) => amountKey(assignment.baseAmount) === amountKey(target.baseAmount));
}

/** 공고 하나의 배정이다. 나누기를 켜기 전에 본 공고면 null이다. */
export function planFor(
  input: DecideAccountValuesInput,
  target: SplitTarget,
  state: ValueSplitState,
  byAuction: AssignmentsByAuction,
  gains: GainOf,
  recent: RecentBidders,
): PlannedAuction | null {
  const mine = byAuction.get(target.auctionAttemptId) ?? [];
  // 사업장이 하나면 배정하는 값이 지금 보이는 값과 같아, 전에 본 공고도 배정해 남긴다.
  if (mine.length === 0 && input.valued.businesses.length > 1 && state.shownAuctionIds.has(target.auctionAttemptId)) return null;
  const opened = plannedBusinessesOf(input, mine);
  const elsewhere = state.elsewhere.filter((assignment) => assignment.auctionAttemptId === target.auctionAttemptId);
  return planOf(input.valued, target, mine, elsewhere, gains, {
    ids: new Set(opened.map((business) => business.registeredBusinessId)),
    recentIds: recentBusinessIds(opened, recent.get(target.auctionAttemptId)),
  });
}

function planOf(
  valued: WorkspaceLearnedPick,
  target: SplitTarget,
  mine: readonly StoredValueSplitAssignment[],
  elsewhere: readonly StoredValueSplitAssignment[],
  gains: GainOf,
  { ids: opened, recentIds }: { readonly ids: ReadonlySet<bigint>; readonly recentIds: ReadonlySet<bigint> },
): PlannedAuction {
  const members = valued.businesses;
  const ownOf = (business: WorkspaceBusinessRecord) => target.own.get(business.registeredBusinessId)!;
  // 원래 받을 값이 없는 사업장에는 형제의 회차로 값을 만들어 주지 않는다. 주면 여는 순서에 따라 값이 있다가 없다가 한다. 전에 받은 배수가 있으면 돌려준다.
  const canReceive = (business: WorkspaceBusinessRecord) => {
    const own = ownOf(business);
    return own.kind === "value" || isUnread(own) || mine.some((assignment) => assignment.businessNumber === business.businessNumber);
  };
  const current = atBase(mine, target);
  // 다시 등록한 사업장은 번호가 새로 붙지만 같은 사업장이다. 사업자번호로 찾아 전에 받은 값을 그대로 준다.
  const byNumber = new Map(current.map((assignment) => [assignment.businessNumber, assignment]));
  const byBusiness = new Map<bigint, ValueSplitAssignment>();
  const unassigned: WorkspaceBusinessRecord[] = [];
  for (const business of members) {
    const assigned = byNumber.get(business.businessNumber);
    if (assigned !== undefined) byBusiness.set(business.registeredBusinessId, assigned);
    else if (opened.has(business.registeredBusinessId) && canReceive(business)) unassigned.push(business);
  }
  const settled = (unread: boolean): PlannedAuction => ({ byBusiness, added: [], unread });
  if (unassigned.length === 0) return settled(false);
  // 한 사업장이라도 자기 값을 읽지 못했으면 이번에는 배정하지 않는다. 없는 줄 알고 다른 값을 배정하면 그 값이 굳는다.
  if (unassigned.some((business) => isUnread(ownOf(business)))) return settled(true);
  // 이번에 정하지 않는 사업장이 이 공고에서 전에 받은 배수는 비워 둔다. 그 값으로 이미 넣었을 수 있고, 다시 열거나 다시 등록하면 그대로 돌려준다.
  const asking = new Set(unassigned.map((business) => business.businessNumber));
  const reservedCells = new Map(mine.flatMap((assignment) =>
    asking.has(assignment.businessNumber) || byNumber.has(assignment.businessNumber) ? [] : [[assignment.businessNumber, assignment.cell]]));
  // 다음 값을 고를 지난 회차를 읽지 못했다. 회차가 부족한 것과 다르다.
  if (valued.rounds === null && unassigned.length + current.length + reservedCells.size > 1) return settled(true);
  const businesses = new Map(members.map((business) => [business.registeredBusinessId, business]));
  const { rule } = target;
  const firstNumber = current.find((assignment) => assignment.sequence === 1)?.businessNumber;
  const planned = planValueSplit({
    turn: turnOf(target.auctionAttemptId, members.map((business) => business.registeredBusinessId), recentIds),
    firstBusinessId: members.find((business) => business.businessNumber === firstNumber)?.registeredBusinessId ?? null,
    unassigned: unassigned.map((business) => {
      const own = ownOf(business);
      // 다른 계정에서 기초금액이 정정돼 배수가 바뀌었을 수 있다. 이 기초금액으로 받은 것이 먼저다.
      const theirs = elsewhere.filter((assignment) => assignment.businessNumber === business.businessNumber);
      return {
        registeredBusinessId: business.registeredBusinessId,
        ownCell: own.kind === "value" && own.method !== "national-rule" ? cellOf(own.position.baseRelativeRate, target.floorRate) : null,
        carriedCell: mine.filter((assignment) => assignment.businessNumber === business.businessNumber).at(-1)?.cell ?? null,
        elsewhereCell: (theirs.find((assignment) => amountKey(assignment.baseAmount) === amountKey(target.baseAmount)) ?? theirs.at(-1))?.cell ?? null,
      };
    }),
    takenCells: [...current.map((assignment) => assignment.cell), ...reservedCells.values()],
    ruleCells: rule?.state === "applicable" ? rule.positions.map((position) => cellOf(position.baseRelativeRate, target.floorRate)) : [],
    amountOf: (cell) => amountKey(positionAmount(target.baseAmount, target.floorRate, multipleText(cell))),
    gainOf: gains,
  });
  const cells = [...current.map((assignment) => assignment.cell), ...planned.map((plan) => plan.cell)];
  const added = planned.map((plan, index) => {
    const business = businesses.get(plan.registeredBusinessId)!;
    const basisSupplierPartyId = plan.basisBusinessId === null ? null : businesses.get(plan.basisBusinessId)?.supplierPartyId ?? null;
    const own = ownOf(business);
    return assignmentOf({
      plan, sequence: current.length + index + 1, target, business, own, basisSupplierPartyId, valued,
      expectation: expectationOf(gains(business.registeredBusinessId), plan.cell, cells, own, target),
    });
  });
  for (const assignment of added) byBusiness.set(assignment.registeredBusinessId, assignment);
  return { byBusiness, added, unread: false };
}

function isUnread(value: BusinessValueRecord): boolean {
  return value.kind === "not-computed" && value.readFailed === true;
}
