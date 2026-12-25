/**
 * @module 책임: 한 계정의 사업장끼리 값을 나누는 규칙(ADR 0142)으로 공고마다의 배정을 읽고, 공고를 연 사업장에 새로 배정해 기록하고, 사업장마다 화면에 낼 값을
 * 정한다. 다른 계정과 겹치는지는 보지 않는다.
 *
 * 배정은 공고를 연 사업장에만 한다. 함께 연 사업장은 한 transaction에서 공고마다 돌린 순서로 받고, 나중에 연 사업장은 그 위의 다음 값을 받는다. 기록하지
 * 못하면 값을 내지 않는다 — 기록 없는 값을 보이면 다음 요청이 그 값을 다른 사업장에 줄 수 있다.
 */
import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { READ_FAILED, type AccountValueRecord } from "../../../application/decide-business-value";
import type { WorkspaceBusinessRecord } from "../../../application/decide-learned-pick";
import { VALUE_SPLIT_RULE_VERSION } from "../domain/plan-value-split";
import type { DecideAccountValuesInput } from "./account-value-request";
import { byAuctionOf, gainsOf, planFor, unassignedAuctionIds, type GainOf, type PlannedAuction, type SplitTarget } from "./plan-auction-assignments";
import { readRecentBidders } from "./recent-bidders";
import { assignedValueOf } from "./value-split-record";
import type { ValueSplitPolicy, ValuesByAuction } from "./value-split-policy";
import type { ValueSplitStore } from "./value-split-store";

export class AccountSplit implements ValueSplitPolicy {
  constructor(private readonly transactions: UnitOfWork, private readonly store: ValueSplitStore) {}

  hidesValues(businessCount: number): boolean {
    return businessCount > 1;
  }

  /** 공고를 열었으면(`open`) 배정을 남기고 그 값을 낸다. 받기(`receive`)도 이 범위에서는 연 것과 같다. 남긴 배정은 되돌리지 않는다. */
  async settleValues(input: DecideAccountValuesInput, targets: readonly SplitTarget[]): Promise<ValuesByAuction> {
    const planned = await this.resolve(input, targets, gainsOf(input.valued));
    const byId = new Map(targets.map((target) => [target.auctionAttemptId, target]));
    return new Map([...planned].map(([id, plan]) => [id, new Map(input.valued.businesses.map((business) =>
      [business.registeredBusinessId, valueOf(business, byId.get(id)!, plan, input)]))]));
  }

  /** 공고마다의 배정이다. 나누기를 켜기 전에 본 공고는 빠진다. 새로 배정할 것이 없으면 잠그지 않는다. */
  private async resolve(input: DecideAccountValuesInput, targets: readonly SplitTarget[], gains: GainOf): Promise<ReadonlyMap<bigint, PlannedAuction>> {
    const { purpose, valued: { businesses } } = input;
    const opened = openedIn(input);
    const query = {
      workspaceId: input.workspaceId,
      businessNumbers: (purpose.kind === "list" && businesses.length === 1 ? businesses : opened).map((business) => business.businessNumber),
      auctionAttemptIds: targets.map((target) => target.auctionAttemptId),
    };
    const { before, recent } = await this.transactions.run(async (transaction) => {
      const state = await this.store.read(transaction, query);
      return { before: state, recent: await readRecentBidders(this.store, transaction, {
        businesses: opened, asOf: input.asOf, auctionAttemptIds: unassignedAuctionIds(opened, targets, byAuctionOf(state.assignments)),
      }) };
    });
    const beforeByAuction = byAuctionOf(before.assignments);
    const seen = new Map<bigint, PlannedAuction>();
    for (const target of targets) {
      // 처음 배정하는 공고가 수백 건이면 계산이 1초 안팎 걸린다. 공고마다 밀린 요청을 먼저 처리하게 한다. 잠근 뒤의 계산에서는 차례를 주지 않는다 —
      // 앞에서 기억한 합을 다시 써서 짧고, 잠금을 오래 쥐면 안 된다.
      if (seen.size > 0) await new Promise((resolve) => setImmediate(resolve));
      const plan = planFor(input, target, before, beforeByAuction, gains, recent);
      if (plan !== null) seen.set(target.auctionAttemptId, plan);
    }
    const pending = targets.filter((target) => (seen.get(target.auctionAttemptId)?.added.length ?? 0) > 0);
    if (opened.length === 0 || pending.length === 0) return seen;
    const written = await this.transactions.run(async (transaction) => {
      await this.store.lock(transaction, query);
      // 잠그기 전에 다른 요청이 배정했을 수 있어 다시 읽고 다시 정한다.
      const state = await this.store.read(transaction, { ...query, auctionAttemptIds: pending.map((target) => target.auctionAttemptId) });
      const byAuction = byAuctionOf(state.assignments);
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

/** 이번 요청이 공고를 연 사업장이다. */
function openedIn({ purpose, valued }: DecideAccountValuesInput): readonly WorkspaceBusinessRecord[] {
  return purpose.kind === "open" || purpose.kind === "receive"
    ? valued.businesses.filter((business) => purpose.businessIds.includes(business.registeredBusinessId))
    : [];
}

function valueOf(business: WorkspaceBusinessRecord, target: SplitTarget, planned: PlannedAuction, input: DecideAccountValuesInput): AccountValueRecord {
  const own = target.own.get(business.registeredBusinessId)!;
  const assigned = planned.byBusiness.get(business.registeredBusinessId);
  if (assigned !== undefined) return assignedValueOf(assigned, business.supplierPartyId);
  if (planned.unread) return READ_FAILED;
  if (!openedIn(input).includes(business)) return input.purpose.kind === "list" && own.kind === "value" ? { kind: "not-opened" } : own;
  // 줄 값이 없는 공고는 원래 까닭을 그대로 낸다. 값이 있는데 배정하지 못했으면(남은 금액이 없음) 겹치는 값을 보이지 않는다.
  return own.kind === "value" ? { kind: "not-computed" } : own;
}
