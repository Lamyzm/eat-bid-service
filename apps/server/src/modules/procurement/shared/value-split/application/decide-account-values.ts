/**
 * @module 책임: 계정의 사업장 × 공고 값을 한 번에 정한다. 나누기 스위치가 켜졌으면 사업장마다 원래 받을 값을 재료로 서로 다른 값을 배정해 기록하고, 이미
 * 배정한 공고는 기록한 값을 그대로 낸다(ADR 0141, #1347).
 *
 * 배정은 그 공고의 값을 처음 정할 때 계정의 활성 사업장 전부에 한 transaction으로 한다. 화면이 사업장 하나만 물어도 같으므로 먼저 연 사업장이 좋은
 * 값을 가져가지 않는다. 기록하지 못하면 값을 내지 않는다 — 기록 없는 값을 보이면 다음 요청이 그 값을 다른 사업장에 줄 수 있다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import type { AuctionAmountAccess } from "../../../../entitlement/application/auction-amount-access";
import { businessValueFor, READ_FAILED, type BusinessValueRecord } from "../../../application/decide-business-value";
import { decisionForBusiness, type WorkspaceBusinessRecord, type WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { positionAmount, type BidPositionResult } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { multipleText } from "../../../domain/market-position-pick";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import type { ValueReads } from "../../value-reads/application/value-reads";
import { planValueSplit, VALUE_SPLIT_RULE_VERSION } from "../domain/plan-value-split";
import { SplitGain } from "../domain/split-gain";
import { AccountValues, amountKey } from "./account-values";
import { readRecentBidders, recentBusinessIds, type RecentBidders } from "./recent-bidders";
import { assignedValueOf, assignmentOf, cellOf } from "./value-split-record";
import type { StoredValueSplitAssignment, ValueSplitAssignment, ValueSplitState, ValueSplitStore } from "./value-split-store";

export interface AccountValueAuction {
  readonly auction: { readonly auctionAttemptId: bigint; readonly baseAmount: Money | null; readonly floorRate: BidRate | null };
  readonly access: AuctionAmountAccess | null;
  readonly rule: BidPositionResult | null;
}

export interface DecideAccountValuesInput {
  readonly workspaceId: bigint;
  readonly asOf: Temporal.Instant;
  readonly valued: WorkspaceLearnedPick;
  readonly rows: readonly AccountValueAuction[];
  /** `preview`는 기록한 배정만 읽고, 배정이 없는 사업장에는 원래 값을 낸다. 마감 뒤에 새로 나눈 값은 고객이 본 적 없는 값이다. */
  readonly mode: "assign" | "preview";
}

/** 값을 나눌 수 있는 공고다: 하한 90%, 기초금액 있음, 이용권 있음. */
interface SplitTarget {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly floorRate: BidRate;
  readonly rule: BidPositionResult | null;
  readonly own: ReadonlyMap<bigint, BusinessValueRecord>;
}

interface PlannedAuction {
  /** 이 계정의 활성 사업장마다의 배정이다. */
  readonly byBusiness: ReadonlyMap<bigint, ValueSplitAssignment>;
  readonly added: readonly ValueSplitAssignment[];
  /** 참이면 재료를 읽지 못해 배정이 없는 사업장의 값을 정하지 못했다. */
  readonly unread: boolean;
}

export class DecideAccountValues {
  constructor(
    private readonly transactions: UnitOfWork,
    private readonly store: ValueSplitStore,
    private readonly reads: ValueReads,
    /** `EATBID_VALUE_SPLIT`이다. 꺼져 있으면 배정 표를 읽지도 쓰지도 않는다. */
    readonly enabled: boolean,
  ) {}

  async decide(input: DecideAccountValuesInput): Promise<AccountValues> {
    const { valued, rows } = input;
    const own = new Map(rows.map((row) => [row.auction.auctionAttemptId, ownValuesOf(valued, row)] as const));
    if (!this.enabled || valued.businesses.length === 0) return new AccountValues(own);
    const targets = rows.flatMap((row) => targetOf(row, own.get(row.auction.auctionAttemptId)!));
    if (targets.length === 0) return new AccountValues(own);
    const gains = gainsOf(valued);
    const read = await this.reads.read("split", () => this.resolve(input, targets, gains));
    const values = new Map<bigint, ReadonlyMap<bigint, BusinessValueRecord>>(own);
    const splitAuctionIds = new Set<bigint>();
    for (const target of targets) {
      const planned = read.ok ? read.value.get(target.auctionAttemptId) : undefined;
      if (read.ok && planned === undefined) continue; // 나누기를 켜기 전에 본 공고다. 보인 값을 바꾸지 않는다.
      values.set(target.auctionAttemptId, new Map(valued.businesses.map((business) =>
        [business.registeredBusinessId, valueOf(business, target, planned, input.mode)])));
      if (planned !== undefined && planned.byBusiness.size > 0) splitAuctionIds.add(target.auctionAttemptId);
    }
    return new AccountValues(values, splitAuctionIds);
  }

  /** 공고마다의 배정이다. 나누기를 켜기 전에 본 공고는 빠진다. 새로 배정할 것이 없으면 잠그지 않는다. */
  private async resolve(input: DecideAccountValuesInput, targets: readonly SplitTarget[], gains: GainOf): Promise<ReadonlyMap<bigint, PlannedAuction>> {
    const query = {
      workspaceId: input.workspaceId,
      auctionAttemptIds: targets.map((target) => target.auctionAttemptId),
      businessNumbers: input.valued.businesses.map((business) => business.businessNumber),
    };
    const { businesses } = splitScopeOf(input);
    const { before, recent } = await this.transactions.run(async (transaction) => {
      const state = await this.store.read(transaction, query);
      return { before: state, recent: await readRecentBidders(this.store, transaction, {
        businesses, asOf: input.asOf, auctionAttemptIds: input.mode === "preview" ? [] : unassignedAuctionIds(input, targets, byAuctionOf(state)),
      }) };
    });
    const beforeByAuction = byAuctionOf(before);
    const seen = new Map<bigint, PlannedAuction>();
    for (const target of targets) {
      // 처음 배정하는 공고가 수백 건이면 계산이 1초 안팎 걸린다. 공고마다 밀린 요청을 먼저 처리하게 한다. 잠근 뒤의 계산에서는 차례를 주지 않는다 —
      // 앞에서 기억한 합을 다시 써서 짧고, 잠금을 오래 쥐면 안 된다.
      if (seen.size > 0) await new Promise((resolve) => setImmediate(resolve));
      const plan = planFor(input, target, before, beforeByAuction, gains, recent);
      if (plan !== null) seen.set(target.auctionAttemptId, plan);
    }
    const pending = targets.filter((target) => (seen.get(target.auctionAttemptId)?.added.length ?? 0) > 0);
    if (input.mode === "preview" || pending.length === 0) return seen;
    const written = await this.transactions.run(async (transaction) => {
      await this.store.lock(transaction, query);
      // 잠그기 전에 다른 요청이 배정했을 수 있어 다시 읽고 다시 정한다.
      const state = await this.store.read(transaction, { ...query, auctionAttemptIds: pending.map((target) => target.auctionAttemptId) });
      const byAuction = byAuctionOf(state);
      const plans = new Map(pending.flatMap((target) => {
        const plan = planFor(input, target, state, byAuction, gains, recent);
        return plan === null ? [] : [[target.auctionAttemptId, plan] as const];
      }));
      const assignments = [...plans.values()].flatMap((plan) => plan.added);
      if (assignments.length > 0) {
        await this.store.append(transaction, {
          workspaceId: input.workspaceId, assignedAt: input.asOf, ruleVersion: VALUE_SPLIT_RULE_VERSION, assignments,
        });
      }
      return plans;
    });
    const pendingIds = new Set(pending.map((target) => target.auctionAttemptId));
    return new Map([...[...seen].filter(([id]) => !pendingIds.has(id)), ...written]);
  }
}

type GainOf = (registeredBusinessId: bigint) => SplitGain | null;

/**
 * 사업장마다 다음 값 계산이다. 이번 달 맞춤과 같은 최소 공고 수를 넘긴 업체만 기준이 된다. 회차는 (개찰 달, 공고 번호) 순으로 더한다 — 연구와 덧셈
 * 순서가 같아야 같은 칸이 이긴다. 요청 하나에서 업체마다 한 번만 만든다.
 */
function gainsOf(valued: WorkspaceLearnedPick): GainOf {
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

function ownValuesOf(valued: WorkspaceLearnedPick, row: AccountValueAuction): ReadonlyMap<bigint, BusinessValueRecord> {
  return new Map(valued.businesses.map((business) => [
    business.registeredBusinessId,
    businessValueFor({ auction: row.auction, business, access: row.access, learned: decisionForBusiness(valued, business), rule: row.rule }),
  ]));
}

function targetOf(row: AccountValueAuction, own: ReadonlyMap<bigint, BusinessValueRecord>): readonly SplitTarget[] {
  const { auctionAttemptId, baseAmount, floorRate } = row.auction;
  if (baseAmount === null || floorRate !== LEARNED_PICK_FLOOR_RATE || row.access?.kind !== "granted") return [];
  return [{ auctionAttemptId, baseAmount, floorRate, rule: row.rule, own }];
}

type AssignmentsByAuction = ReadonlyMap<bigint, readonly StoredValueSplitAssignment[]>;

function byAuctionOf(state: ValueSplitState): AssignmentsByAuction {
  const byAuction = new Map<bigint, StoredValueSplitAssignment[]>();
  for (const assignment of state.assignments) {
    const known = byAuction.get(assignment.auctionAttemptId);
    if (known === undefined) byAuction.set(assignment.auctionAttemptId, [assignment]);
    else known.push(assignment);
  }
  return byAuction;
}

/**
 * 값을 함께 나누는 범위다: 새로 배정할 사업장과, 그 범위에 이미 준 배정인지의 판정. 지금은 한 계정이다. 범위를 바꾸면 `ValueSplitStore`의 조회·잠금과
 * 배정 표의 unique 제약도 같은 범위로 바꿔야 한다. 번호 순서는 `turnOf`가 정한다.
 */
function splitScopeOf(input: DecideAccountValuesInput): {
  readonly businesses: readonly WorkspaceBusinessRecord[];
  readonly includes: (assignment: StoredValueSplitAssignment) => boolean;
} {
  return { businesses: input.valued.businesses, includes: (assignment) => assignment.workspaceId === input.workspaceId };
}

/** 아직 배정받지 못한 사업장이 있는 공고다. */
function unassignedAuctionIds(input: DecideAccountValuesInput, targets: readonly SplitTarget[], byAuction: AssignmentsByAuction): readonly bigint[] {
  const { businesses, includes } = splitScopeOf(input);
  return targets.flatMap((target) => {
    const assigned = new Set((byAuction.get(target.auctionAttemptId) ?? []).flatMap((assignment) =>
      includes(assignment) && amountKey(assignment.baseAmount) === amountKey(target.baseAmount) ? [assignment.businessNumber] : []));
    return businesses.every((business) => assigned.has(business.businessNumber)) ? [] : [target.auctionAttemptId];
  });
}

/** 공고 하나의 배정이다. 나누기를 켜기 전에 본 공고면 null이다. */
function planFor(
  input: DecideAccountValuesInput,
  target: SplitTarget,
  state: ValueSplitState,
  byAuction: AssignmentsByAuction,
  gains: GainOf,
  recent: RecentBidders,
): PlannedAuction | null {
  const assignments = byAuction.get(target.auctionAttemptId) ?? [];
  const mine = assignments.filter(splitScopeOf(input).includes);
  if (mine.length === 0 && state.shownAuctionIds.has(target.auctionAttemptId)) return null;
  const { businesses } = splitScopeOf(input);
  const recentIds = recentBusinessIds(businesses, recent.get(target.auctionAttemptId));
  return planOf(input.mode, businesses, input.valued, target, mine, assignments, gains, recentIds);
}

function planOf(
  mode: DecideAccountValuesInput["mode"],
  members: readonly WorkspaceBusinessRecord[],
  valued: WorkspaceLearnedPick,
  target: SplitTarget,
  mine: readonly StoredValueSplitAssignment[],
  assignments: readonly StoredValueSplitAssignment[],
  gains: GainOf,
  recentIds: ReadonlySet<bigint>,
): PlannedAuction {
  const current = mine.filter((assignment) => amountKey(assignment.baseAmount) === amountKey(target.baseAmount));
  // 다시 등록한 사업장은 번호가 새로 붙지만 같은 사업장이다. 사업자번호로 찾아 전에 받은 값을 그대로 준다.
  const byNumber = new Map(current.map((assignment) => [assignment.businessNumber, assignment]));
  const byBusiness = new Map<bigint, ValueSplitAssignment>();
  const unassigned: WorkspaceBusinessRecord[] = [];
  for (const business of members) {
    const assigned = byNumber.get(business.businessNumber);
    if (assigned === undefined) unassigned.push(business);
    else byBusiness.set(business.registeredBusinessId, assigned);
  }
  const settled = (unread: boolean): PlannedAuction => ({ byBusiness, added: [], unread });
  if (unassigned.length === 0 || mode === "preview") return settled(false);
  const ownOf = (business: WorkspaceBusinessRecord) => target.own.get(business.registeredBusinessId)!;
  // 한 사업장이라도 자기 값을 읽지 못했으면 이번에는 배정하지 않는다. 없는 줄 알고 다른 값을 배정하면 그 값이 굳는다.
  if (unassigned.some((business) => isUnread(ownOf(business)))) return settled(true);
  // 다음 값을 고를 지난 회차를 읽지 못했다. 회차가 부족한 것과 다르다.
  if (valued.rounds === null && unassigned.length + current.length > 1) return settled(true);

  // 정정된 기초금액에서도 빠진 사업장의 배수를 비워 둔다. 그 값으로 이미 넣었을 수 있고, 다시 등록하면 그대로 돌려준다.
  const active = new Set(members.map((business) => business.businessNumber));
  const departedCells = new Map(mine.flatMap((assignment) =>
    active.has(assignment.businessNumber) || byNumber.has(assignment.businessNumber) ? [] : [[assignment.businessNumber, assignment.cell]]));
  const businesses = new Map(members.map((business) => [business.registeredBusinessId, business]));
  const { rule } = target;
  const planned = planValueSplit({
    auctionAttemptId: target.auctionAttemptId,
    businessIds: members.map((business) => business.registeredBusinessId),
    recentIds,
    unassigned: unassigned.map((business) => {
      const own = ownOf(business);
      return {
        registeredBusinessId: business.registeredBusinessId,
        ownCell: own.kind === "value" && own.method !== "national-rule" ? cellOf(own.position.baseRelativeRate, target.floorRate) : null,
        ...carriedCellsOf(business.businessNumber, mine, assignments),
      };
    }),
    takenCells: [...current.map((assignment) => assignment.cell), ...departedCells.values()],
    ruleCells: rule?.state === "applicable" ? rule.positions.map((position) => cellOf(position.baseRelativeRate, target.floorRate)) : [],
    amountOf: (cell) => amountKey(positionAmount(target.baseAmount, target.floorRate, multipleText(cell))),
    gainOf: gains,
  });
  const added = planned.map((plan, index) => {
    const business = businesses.get(plan.registeredBusinessId)!;
    const basisSupplierPartyId = plan.basisBusinessId === null ? null : businesses.get(plan.basisBusinessId)?.supplierPartyId ?? null;
    return assignmentOf({ plan, sequence: current.length + index + 1, target, business, own: ownOf(business), basisSupplierPartyId, valued });
  });
  for (const assignment of added) byBusiness.set(assignment.registeredBusinessId, assignment);
  return { byBusiness, added, unread: false };
}

/** 이 계정에서 가장 나중에 받은 배수와, 그것이 없을 때 다른 계정에서 같은 사업장이 가장 먼저 받은 배수다. */
function carriedCellsOf(
  businessNumber: string,
  mine: readonly StoredValueSplitAssignment[],
  assignments: readonly StoredValueSplitAssignment[],
): { readonly carriedCell: number | null; readonly elsewhereCell: number | null } {
  const same = (assignment: StoredValueSplitAssignment) => assignment.businessNumber === businessNumber;
  const here = mine.filter(same).at(-1);
  return { carriedCell: here?.cell ?? null, elsewhereCell: here === undefined ? assignments.find(same)?.cell ?? null : null };
}

function isUnread(value: BusinessValueRecord): boolean {
  return value.kind === "not-computed" && value.readFailed === true;
}

function valueOf(business: WorkspaceBusinessRecord, target: SplitTarget, planned: PlannedAuction | undefined, mode: DecideAccountValuesInput["mode"]): BusinessValueRecord {
  const own = target.own.get(business.registeredBusinessId)!;
  const assigned = planned?.byBusiness.get(business.registeredBusinessId);
  if (assigned !== undefined) return assignedValueOf(assigned, business.supplierPartyId);
  if (planned === undefined || planned.unread) return READ_FAILED;
  if (mode === "preview") return own;
  // 줄 값이 없는 공고는 원래 까닭을 그대로 낸다. 값이 있는데 배정하지 못했으면(남은 금액이 없음) 겹치는 값을 보이지 않는다.
  return own.kind === "value" ? { kind: "not-computed" } : own;
}
