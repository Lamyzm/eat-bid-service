/**
 * @module 책임: 사업장 × 공고 값을 번호표로 정하는 관문이다(ADR 0148). 묶음 전원의 번호를 한 번에 저장하고, 저장이 끝난 뒤에 값을 낸다. 목록·상세·확장이
 * 같은 관문에 묻는다.
 *
 * 순서는 읽기 → 계획 → (새 번호가 있으면) 잠금 → 다시 읽기 → 다시 계획 → 저장 → 값이다. 저장하지 못한 공고는 값을 내지 않고 읽지 못함으로 닫는다.
 * 저장하지 않은 값을 보이면 다음 요청이 그 값을 다른 사업장에 줄 수 있다.
 */
import type { Temporal } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { businessValueFor, READ_FAILED, type AccountValueRecord, type BusinessValueRecord } from "../../../application/decide-business-value";
import { kstMonthOf, kstMonthStart, shiftKstMonth, type KstMonth } from "../../../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import type { ValueReads } from "../../value-reads/application/value-reads";
import { countingMonthsOf, type FirmBidMonth, type TicketNotice } from "../domain/ticket-notice-fit";
import type { AccountValueGate } from "./account-value-gate";
import type { AccountValueAuction, DecideAccountValuesInput } from "./account-value-request";
import { AccountValues } from "./account-values";
import { planGroupTickets, type GroupPlan, type TicketFacts } from "./plan-group-tickets";
import type { TicketTarget } from "./standing-tickets";
import { ticketGroupsOf, withUngrouped, type TicketGroup, type TicketGroups } from "./ticket-group";
import { ticketValueOf } from "./ticket-record";
import type { NumberProfile, TicketState, TicketStateQuery, TicketStore } from "./ticket-store";

type Transaction = Parameters<Parameters<UnitOfWork["run"]>[0]>[0];

/** 공고 하나와 묶음 하나의 계획이다. 한 계정의 사업장이 서로 다른 묶음에 들 수 있어 공고 하나에 계획이 여럿일 수 있다. */
interface PlannedPair {
  readonly target: TicketTarget;
  readonly group: TicketGroup;
  readonly plan: GroupPlan;
  /** 새 번호를 저장하지 못했다. 저장해 둔 번호는 그대로 낸다. */
  readonly unsaved?: true;
}

interface Resolved {
  /** 값을 물을 수 있는 번호다. 저장하기 전에 다시 계획할 때도 같은 번호로 묻는다. */
  readonly asked: ReadonlySet<string>;
  readonly groups: TicketGroups;
  readonly pairs: readonly PlannedPair[];
  readonly facts: TicketFacts | null;
}

export class DecideTicketValues implements AccountValueGate {
  readonly enabled = true;

  constructor(
    private readonly transactions: UnitOfWork,
    private readonly store: TicketStore,
    private readonly reads: ValueReads,
  ) {}

  /** 사업장이 하나인 계정도 번호를 받는다. 같은 번호의 묶음에 다른 사업장이 있을 수 있어 계정의 사업장 수로는 알 수 없다. */
  replacesOwnValues(businessCount: number): boolean {
    return businessCount > 0;
  }

  async decide(input: DecideAccountValuesInput): Promise<AccountValues> {
    const { businesses } = input.valued;
    const targets = new Map(input.rows.flatMap((row) => {
      const target = targetOf(row);
      return target === null ? [] : [[target.auctionAttemptId, target] as const];
    }));
    const read = targets.size === 0 || businesses.length === 0
      ? null
      : await this.reads.read("split", () => this.resolve(input, [...targets.values()]));
    const resolved = read?.ok === true ? await this.saved(input, read.value) : null;
    const pairs = new Map((resolved?.pairs ?? []).map((pair) => [pairKey(pair.target, pair.group), pair]));
    const valueOf = (row: AccountValueAuction, businessNumber: string): AccountValueRecord => {
      const target = targets.get(row.auction.auctionAttemptId);
      if (target === undefined) return valueWithoutTicket(row);
      if (resolved === null) return READ_FAILED;
      const group = resolved.groups.byNumber.get(businessNumber);
      const pair = group === undefined ? undefined : pairs.get(pairKey(target, group));
      const member = group?.members.find((entry) => entry.businessNumber === businessNumber);
      if (pair === undefined || member === undefined) return { kind: "not-computed" };
      return pair.unsaved === true && unsavedFor(pair.plan, businessNumber) ? READ_FAILED : ticketValueOf(pair.plan, member, target, resolved.facts);
    };
    return new AccountValues(
      new Map(input.rows.map((row) => [
        row.auction.auctionAttemptId,
        new Map(businesses.map((business) => [business.registeredBusinessId, valueOf(row, business.businessNumber)] as const)),
      ])),
      new Set(targets.keys()),
    );
  }

  /** 저장한 번호를 읽고, 물은 사업장에 번호가 없는 공고만 재료를 읽어 다시 계획한다. 모두 번호가 있으면 재료를 읽지 않는다. */
  private resolve(input: DecideAccountValuesInput, targets: readonly TicketTarget[]): Promise<Resolved> {
    const numbers = askedNumbersOf(input);
    return this.transactions.run(async (transaction) => {
      const profiles = await this.store.readNumbers(transaction, { businessNumbers: numbers, at: input.asOf });
      const asked = input.purpose.kind === "closed" ? numbers : countedNumbersOf(profiles, input.workspaceId, numbers);
      const found = ticketGroupsOf(profiles, asked);
      const groups = input.purpose.kind === "closed" ? withUngrouped(found, input.workspaceId, input.valued.businesses) : found;
      const state = await this.store.readState(transaction, stateQueryOf(groups, groups.all, targets));
      const wanted = new Set(asked);
      const planAll = (chosen: readonly { target: TicketTarget; group: TicketGroup }[], facts: TicketFacts | null) => chosen.map(({ target, group }): PlannedPair => ({
        target, group, plan: planGroupTickets({ group, target, state, asked: wanted, purpose: input.purpose.kind, facts }),
      }));
      const first = planAll(targets.flatMap((target) => groups.all.map((group) => ({ target, group }))), null);
      const undecided = first.filter((pair) => pair.plan.unnumbered.size > 0);
      if (undecided.length === 0) return { asked: wanted, groups, pairs: first, facts: null };
      const facts = await this.readFacts(transaction, input.asOf, undecided, state);
      const again = new Map(planAll(undecided, facts).map((pair) => [pairKey(pair.target, pair.group), pair]));
      return { asked: wanted, groups, pairs: first.map((pair) => again.get(pairKey(pair.target, pair.group)) ?? pair), facts };
    });
  }

  /** 새 번호를 정할 재료다. 번호를 주지 않는 공고뿐이면 차례에만 쓰는 공고 사실과 지난 투찰은 읽지 않는다. */
  private async readFacts(transaction: Transaction, asOf: Temporal.Instant, undecided: readonly PlannedPair[], state: TicketState): Promise<TicketFacts> {
    const auctionAttemptIds = distinct(undecided.map((pair) => pair.target.auctionAttemptId));
    // 첫 번호를 받은 사업장이 묶음을 떠났어도 뒤 사업장은 그 목록에서 이어 받는다(결정 6).
    const bases = state.tickets.flatMap((ticket) => ticket.basisSupplierPartyId ?? []);
    const supplierPartyIds = distinct([...partiesOf(undecided.map((pair) => pair.group)), ...bases]);
    const lists = await this.store.readLists(transaction, { auctionAttemptIds, supplierPartyIds });
    const ordering = undecided.filter((pair) => [...pair.plan.unnumbered.values()].includes("unread"));
    if (ordering.length === 0) return { lists, notices: new Map(), bidMonths: new Map() };
    const notices = await this.store.readNotices(transaction, distinct(ordering.map((pair) => pair.target.auctionAttemptId)));
    const months = await this.store.readBidMonths(transaction, {
      supplierPartyIds: partiesOf(ordering.map((pair) => pair.group)),
      openedFrom: kstMonthStart(earliestCountedMonth(notices.values(), asOf)),
      openedBefore: asOf,
      areaIds: distinct([...notices.values()].flatMap((notice) => notice.areaIds)),
      itemIds: distinct([...notices.values()].flatMap((notice) => notice.itemIds)),
    });
    const bidMonths = new Map<bigint, FirmBidMonth[]>();
    for (const month of months) bidMonths.set(month.supplierPartyId, [...bidMonths.get(month.supplierPartyId) ?? [], month]);
    return { lists, notices, bidMonths };
  }

  /** 새 번호를 저장한다. 저장하지 못하면 그 공고들만 `unsaved`로 표시한다. 마감 뒤에는 저장하지 않는다. */
  private async saved(input: DecideAccountValuesInput, resolved: Resolved): Promise<Resolved> {
    const adding = resolved.pairs.filter((pair) => pair.plan.added.length > 0);
    if (input.purpose.kind === "closed" || adding.length === 0) return resolved;
    const { asked, groups, facts } = resolved;
    const changed = distinct(adding.map((pair) => pair.group));
    const query = stateQueryOf(groups, changed, adding.map((pair) => pair.target));
    const written = await this.reads.read("split", () => this.transactions.run(async (transaction) => {
      await this.store.lock(transaction, query);
      // 잠그기 전에 다른 요청이 저장했을 수 있어 다시 읽고 다시 정한다. 재료는 이 요청이 읽은 것을 그대로 쓴다.
      const state: TicketState = await this.store.readState(transaction, query);
      const pairs = adding.map(({ target, group }): PlannedPair => ({
        target, group, plan: planGroupTickets({ group, target, state, asked, purpose: input.purpose.kind, facts }),
      }));
      const tickets = pairs.flatMap((pair) => pair.plan.added);
      if (tickets.length > 0) await this.store.append(transaction, { assignedAt: input.asOf, tickets });
      return pairs;
    }));
    const after = new Map((written.ok ? written.value : adding.map((pair): PlannedPair => ({ ...pair, unsaved: true })))
      .map((pair) => [pairKey(pair.target, pair.group), pair]));
    return { ...resolved, pairs: resolved.pairs.map((pair) => after.get(pairKey(pair.target, pair.group)) ?? pair) };
  }
}

/** 저장하지 못한 계획에서 이 사업장의 값이 새 번호에 달렸는가. */
function unsavedFor(plan: GroupPlan, businessNumber: string): boolean {
  return plan.unnumbered.has(businessNumber) || plan.added.some((ticket) => ticket.businessNumber === businessNumber);
}

/** 값을 묻는 사업장이다. 확장은 연 사업장 하나만 묻지만, 번호는 묶음 전원에게 함께 준다. */
function askedNumbersOf({ purpose, valued }: DecideAccountValuesInput): readonly string[] {
  return valued.businesses
    .filter((business) => purpose.kind !== "open" || purpose.businessIds.includes(business.registeredBusinessId))
    .map((business) => business.businessNumber);
}

/**
 * 묻는 계정이 등록했고 이용권도 있는 번호다. 고객은 묻는 번호가 모두 여기에 든다. 점검 계정의 등록은 읽은 사실에 없어(ADR 0151) 하나도 들지 않는다.
 * 점검 계정이 고객과 같은 번호를 등록해도 그 화면을 연 것으로 고객의 번호가 정해지지 않는다.
 */
function countedNumbersOf(profiles: readonly NumberProfile[], workspaceId: bigint, numbers: readonly string[]): readonly string[] {
  const counted = new Set(profiles
    .filter(({ facts }) => facts.registrations.some((entry) => entry.workspaceId === workspaceId && entry.active && entry.accountHasPass))
    .map((profile) => profile.businessNumber));
  return numbers.filter((number) => counted.has(number));
}

function targetOf(row: AccountValueAuction): TicketTarget | null {
  const { auctionAttemptId, baseAmount, floorRate } = row.auction;
  if (baseAmount === null || floorRate !== LEARNED_PICK_FLOOR_RATE || row.access?.kind !== "granted") return null;
  return { auctionAttemptId, baseAmount, floorRate, rule: row.rule };
}

/** 번호를 주지 않는 공고(하한 88%, 이용권 없음, 기초금액 없음)의 칸이다. 업체와 상관없이 같은 까닭이라 업체 결정을 넘기지 않는다. */
function valueWithoutTicket(row: AccountValueAuction): BusinessValueRecord {
  return businessValueFor({ auction: row.auction, business: { supplierPartyId: null }, access: row.access, learned: { kind: "off" }, rule: row.rule });
}

function stateQueryOf(groups: TicketGroups, chosen: readonly TicketGroup[], targets: readonly TicketTarget[]): TicketStateQuery {
  return {
    auctionAttemptIds: distinct(targets.map((target) => target.auctionAttemptId)),
    groupWorkspaceIds: chosen.map((group) => group.workspaceId),
    businessNumbers: chosen.flatMap((group) => group.members.map((member) => member.businessNumber)),
    supplierPartyIds: partiesOf(chosen),
    ledgerWorkspaceIds: groups.ledgerWorkspaceIds,
  };
}

function partiesOf(groups: readonly TicketGroup[]): readonly bigint[] {
  return distinct(groups.flatMap((group) => group.members.flatMap((member) => member.supplierPartyId ?? [])));
}

/** 지난 투찰을 읽기 시작할 달이다. 공고마다 세는 달을 모두 덮는다. 올라온 시각을 모르는 공고는 셀 달이 없어 읽는 날의 열두 달 앞을 넘지 않는다. */
function earliestCountedMonth(notices: Iterable<TicketNotice>, asOf: Temporal.Instant): KstMonth {
  return [...notices].flatMap((notice) => countingMonthsOf(notice.postedAt)?.from ?? [])
    .reduce((earliest, month) => month < earliest ? month : earliest, shiftKstMonth(kstMonthOf(asOf), -12));
}

function pairKey(target: TicketTarget, group: TicketGroup): string {
  return `${target.auctionAttemptId}:${group.workspaceId}`;
}

function distinct<Value>(values: readonly Value[]): readonly Value[] {
  return [...new Set(values)];
}
