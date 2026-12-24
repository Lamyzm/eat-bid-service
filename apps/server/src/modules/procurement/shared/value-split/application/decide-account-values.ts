/**
 * @module 책임: 계정의 사업장 × 공고 값을 한 번에 정한다. 나누기 스위치가 켜졌으면 사업장마다 원래 받을 값을 재료로 서로 다른 값을 배정해 기록하고, 이미
 * 배정한 공고는 기록한 값을 그대로 낸다(ADR 0140, #1347).
 *
 * 배정은 그 공고의 값을 처음 정할 때 계정의 활성 사업장 전부에 한 transaction으로 한다. 화면이 사업장 하나만 물어도 같으므로 먼저 연 사업장이 좋은
 * 값을 가져가지 않는다. 기록하지 못하면 값을 내지 않는다 — 기록 없는 값을 보이면 다음 요청이 그 값을 다른 사업장에 줄 수 있다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import type { AuctionAmountAccess } from "../../../../entitlement/application/auction-amount-access";
import { businessValueFor, READ_FAILED, type BusinessValueRecord } from "../../../application/decide-business-value";
import { decisionForBusiness, type WorkspaceBusinessRecord, type WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { positionAmount, positionBaseRelativeRate, type BidPositionResult } from "../../../domain/bid-position-rule";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import { multipleText } from "../../../domain/market-position-pick";
import { MARKET_POSITION_PICK } from "../../../domain/market-position-pick-table";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import type { ValueReads } from "../../value-reads/application/value-reads";
import { planValueSplit, turnOf, VALUE_SPLIT_RULE_VERSION } from "../domain/plan-value-split";
import { SplitGain, widestGapCell } from "../domain/split-gain";
import { AccountValues, amountKey, type SplitAuctionValues } from "./account-values";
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
  /** `preview`는 기록한 배정만 읽고 새로 쓰지 않는다. 마감 뒤에 마감 시각 기준으로 고르는 값은 고객이 그때 본 값이 아니다. */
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
  readonly all: readonly ValueSplitAssignment[];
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
    const splits = new Map<bigint, SplitAuctionValues>();
    for (const target of targets) {
      const planned = read.ok ? read.value.get(target.auctionAttemptId) : undefined;
      if (read.ok && planned === undefined) continue; // 나누기를 켜기 전에 본 공고다. 보인 값을 바꾸지 않는다.
      values.set(target.auctionAttemptId, new Map(valued.businesses.map((business) =>
        [business.registeredBusinessId, valueOf(business, target, planned, input.mode)])));
      if (planned !== undefined && planned.all.length > 0) splits.set(target.auctionAttemptId, splitValuesOf(input, target, planned, gains));
    }
    return new AccountValues(values, splits);
  }

  /** 공고마다의 배정이다. 나누기를 켜기 전에 본 공고는 빠진다. 새로 배정할 것이 없으면 잠그지 않는다. */
  private async resolve(input: DecideAccountValuesInput, targets: readonly SplitTarget[], gains: GainOf): Promise<ReadonlyMap<bigint, PlannedAuction>> {
    const query = {
      workspaceId: input.workspaceId,
      auctionAttemptIds: targets.map((target) => target.auctionAttemptId),
      businessNumbers: input.valued.businesses.map((business) => business.businessNumber),
    };
    const seen = plansOf(input, targets, await this.transactions.run((transaction) => this.store.read(transaction, query)), gains);
    const pending = targets.filter((target) => (seen.get(target.auctionAttemptId)?.added.length ?? 0) > 0);
    if (input.mode === "preview" || pending.length === 0) return seen;
    const written = await this.transactions.run(async (transaction) => {
      await this.store.lock(transaction, query);
      // 잠그기 전에 다른 요청이 배정했을 수 있어 다시 읽고 다시 정한다.
      const state = await this.store.read(transaction, { ...query, auctionAttemptIds: pending.map((target) => target.auctionAttemptId) });
      const plans = plansOf(input, pending, state, gains);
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

function plansOf(
  input: DecideAccountValuesInput,
  targets: readonly SplitTarget[],
  state: ValueSplitState,
  gains: GainOf,
): ReadonlyMap<bigint, PlannedAuction> {
  const byAuction = new Map<bigint, StoredValueSplitAssignment[]>();
  for (const assignment of state.assignments) {
    const known = byAuction.get(assignment.auctionAttemptId);
    if (known === undefined) byAuction.set(assignment.auctionAttemptId, [assignment]);
    else known.push(assignment);
  }
  const plans = new Map<bigint, PlannedAuction>();
  for (const target of targets) {
    const assignments = byAuction.get(target.auctionAttemptId) ?? [];
    const mine = assignments.filter((assignment) => assignment.workspaceId === input.workspaceId);
    if (mine.length === 0 && state.shownAuctionIds.has(target.auctionAttemptId)) continue;
    plans.set(target.auctionAttemptId, planOf(input.valued, target, mine, assignments, gains));
  }
  return plans;
}

function planOf(
  valued: WorkspaceLearnedPick,
  target: SplitTarget,
  mine: readonly StoredValueSplitAssignment[],
  assignments: readonly StoredValueSplitAssignment[],
  gains: GainOf,
): PlannedAuction {
  const current = mine.filter((assignment) => amountKey(assignment.baseAmount) === amountKey(target.baseAmount));
  // 다시 등록한 사업장은 번호가 새로 붙지만 같은 사업장이다. 사업자번호로 찾아 전에 받은 값을 그대로 준다.
  const byNumber = new Map(current.map((assignment) => [assignment.businessNumber, assignment]));
  const byBusiness = new Map<bigint, ValueSplitAssignment>();
  const unassigned: WorkspaceBusinessRecord[] = [];
  for (const business of valued.businesses) {
    const assigned = byNumber.get(business.businessNumber);
    if (assigned === undefined) unassigned.push(business);
    else byBusiness.set(business.registeredBusinessId, assigned);
  }
  const settled = (unread: boolean): PlannedAuction => ({ byBusiness, all: current, added: [], unread });
  if (unassigned.length === 0) return settled(false);
  const ownOf = (business: WorkspaceBusinessRecord) => target.own.get(business.registeredBusinessId)!;
  // 한 사업장이라도 자기 값을 읽지 못했으면 이번에는 배정하지 않는다. 없는 줄 알고 다른 값을 배정하면 그 값이 굳는다.
  if (unassigned.some((business) => isUnread(ownOf(business)))) return settled(true);
  // 다음 값을 고를 지난 회차를 읽지 못했다. 회차가 부족한 것과 다르다.
  if (valued.rounds === null && unassigned.length + current.length > 1) return settled(true);

  const businesses = new Map(valued.businesses.map((business) => [business.registeredBusinessId, business]));
  const { rule } = target;
  const planned = planValueSplit({
    auctionAttemptId: target.auctionAttemptId,
    businessIds: valued.businesses.map((business) => business.registeredBusinessId),
    unassigned: unassigned.map((business) => {
      const own = ownOf(business);
      return {
        registeredBusinessId: business.registeredBusinessId,
        ownCell: own.kind === "value" && own.method !== "national-rule" ? cellOf(own.position.baseRelativeRate, target.floorRate) : null,
        carriedCell: carriedCellOf(business.businessNumber, mine, assignments),
      };
    }),
    takenCells: current.map((assignment) => assignment.cell),
    ruleCells: rule?.state === "applicable" ? rule.positions.map((position) => cellOf(position.baseRelativeRate, target.floorRate)) : [],
    amountOf: (cell) => amountKey(positionAmount(target.baseAmount, target.floorRate, multipleText(cell))),
    gainOf: gains,
  });
  const added = planned.map((plan) => {
    const business = businesses.get(plan.registeredBusinessId)!;
    const basisSupplierPartyId = plan.basisBusinessId === null ? null : businesses.get(plan.basisBusinessId)?.supplierPartyId ?? null;
    return assignmentOf({ plan, target, business, own: ownOf(business), basisSupplierPartyId, valued });
  });
  for (const assignment of added) byBusiness.set(assignment.registeredBusinessId, assignment);
  return { byBusiness, all: [...current, ...added], added, unread: false };
}

/** 이 계정에서 가장 나중에 받은 배수가 먼저다. 없으면 다른 계정에서 같은 사업장이 가장 먼저 받은 배수다. */
function carriedCellOf(
  businessNumber: string,
  mine: readonly StoredValueSplitAssignment[],
  assignments: readonly StoredValueSplitAssignment[],
): number | null {
  const same = (assignment: StoredValueSplitAssignment) => assignment.businessNumber === businessNumber;
  return (mine.findLast(same) ?? assignments.find(same))?.cell ?? null;
}

function isUnread(value: BusinessValueRecord): boolean {
  return value.kind === "not-computed" && value.readFailed === true;
}

function valueOf(business: WorkspaceBusinessRecord, target: SplitTarget, planned: PlannedAuction | undefined, mode: DecideAccountValuesInput["mode"]): BusinessValueRecord {
  const own = target.own.get(business.registeredBusinessId)!;
  const assigned = planned?.byBusiness.get(business.registeredBusinessId);
  if (assigned !== undefined) return assignedValueOf(assigned, business.supplierPartyId, !planned!.added.includes(assigned) || mode === "assign");
  if (planned === undefined || planned.unread) return READ_FAILED;
  // 줄 값이 없는 공고는 원래 까닭을 그대로 낸다. 값이 있는데 배정하지 못했으면(남은 금액이 없음) 겹치는 값을 보이지 않는다.
  return own.kind === "value" ? { kind: "not-computed" } : own;
}

function splitValuesOf(input: DecideAccountValuesInput, target: SplitTarget, planned: PlannedAuction, gains: GainOf): SplitAuctionValues {
  const { baseAmount, floorRate } = target;
  const turn = turnOf(target.auctionAttemptId, input.valued.businesses.map((business) => business.registeredBusinessId));
  const positionOf = (cell: number) => ({
    amount: positionAmount(baseAmount, floorRate, multipleText(cell)),
    baseRelativeRate: positionBaseRelativeRate(floorRate, multipleText(cell)),
  });
  return {
    turn,
    positions: planned.all.map((assignment) => positionOf(assignment.cell)),
    nextPosition: (used) => {
      const cells = used.map((position) => cellOf(position.baseRelativeRate, floorRate));
      const amounts = new Set(used.map((position) => amountKey(position.amount)));
      const blocked = (cell: number) => amounts.has(amountKey(positionOf(cell).amount));
      const basis = turn.find((id) => gains(id) !== null);
      const gain = basis === undefined ? null : gains(basis);
      const cell = gain === null ? widestGapCell(cells, blocked) : gain.next(cells, blocked);
      return cell === null ? null : positionOf(cell);
    },
  };
}
