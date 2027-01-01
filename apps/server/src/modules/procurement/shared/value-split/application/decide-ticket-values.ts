/**
 * @module 책임: 사업장 × 공고 값을 번호표로 정하는 관문이다(ADR 0148·0155). 공고가 자리에 열린 모든 고객의 번호를 한 번에 저장하고, 저장이 끝난 뒤에 값을
 * 낸다. 목록·상세·확장이 같은 관문에 묻는다.
 *
 * 순서는 읽기 → 계획 → (새 번호가 있으면) 잠금 → 다시 읽기 → 다시 계획 → 저장 → 값이다. 저장하지 못한 공고는 값을 내지 않고 읽지 못함으로 닫는다.
 * 저장하지 않은 값을 보이면 다음 요청이 그 값을 다른 사업장에 줄 수 있다.
 */
import type { Temporal } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { isOutOfSeat } from "../../../../entitlement/application/auction-amount-access";
import { businessValueFor, READ_FAILED, type AccountValueRecord, type BusinessValueRecord } from "../../../application/decide-business-value";
import { kstMonthOf, kstMonthStart, shiftKstMonth, type KstMonth } from "../../../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../../../domain/learned-pick-table";
import type { ValueReads } from "../../value-reads/application/value-reads";
import { countingMonthsOf } from "../domain/ticket-notice-fit";
import type { AccountValueGate } from "./account-value-gate";
import type { AccountValueAuction, DecideAccountValuesInput } from "./account-value-request";
import { AccountValues } from "./account-values";
import { groupedBy } from "./grouped-by";
import { planNoticeTickets, type NoticePlan, type TicketFacts } from "./plan-notice-tickets";
import type { TicketTarget } from "./standing-tickets";
import { ticketValueOf } from "./ticket-record";
import { ticketRoundsOf, type TicketRound } from "./ticket-rounds";
import type { TicketState, TicketStateQuery, TicketStore } from "./ticket-store";

type Transaction = Parameters<Parameters<UnitOfWork["run"]>[0]>[0];

interface PlannedRound {
  readonly round: TicketRound;
  readonly plan: NoticePlan;
  /** 새 번호를 저장하지 못했다. 저장해 둔 번호는 그대로 낸다. */
  readonly unsaved?: true;
}

interface Resolved {
  readonly planned: readonly PlannedRound[];
  /** 번호를 주기 전에 본 값을 찾을 계정이다. 저장하기 전에 다시 읽을 때도 같은 장부를 본다. */
  readonly ledgerWorkspaceIds: readonly bigint[];
  readonly facts: TicketFacts | null;
}

export class DecideTicketValues implements AccountValueGate {
  constructor(
    private readonly transactions: UnitOfWork,
    private readonly store: TicketStore,
    private readonly reads: ValueReads,
  ) {}

  async decide(input: DecideAccountValuesInput): Promise<AccountValues> {
    const { businesses } = input.valued;
    const closed = input.purpose.kind === "closed";
    const targets = new Map(input.rows.flatMap((row) => {
      const target = targetOf(row, closed);
      return target === null ? [] : [[target.auctionAttemptId, target] as const];
    }));
    const read = targets.size === 0 || businesses.length === 0
      ? null
      : await this.reads.read("split", () => this.resolve(input, [...targets.values()]));
    const resolved = read?.ok === true ? await this.saved(input, read.value) : null;
    const planned = new Map((resolved?.planned ?? []).map((entry) => [entry.round.target.auctionAttemptId, entry]));
    const valueOf = (row: AccountValueAuction, businessNumber: string): AccountValueRecord => {
      const target = targets.get(row.auction.auctionAttemptId);
      if (target === undefined) return valueWithoutTicket(row);
      if (resolved === null) return READ_FAILED;
      const entry = planned.get(target.auctionAttemptId);
      const member = entry?.round.members.find((candidate) => candidate.businessNumber === businessNumber);
      if (entry === undefined || member === undefined) return { kind: "not-computed" };
      return entry.unsaved === true && unsavedFor(entry.plan, businessNumber) ? READ_FAILED : ticketValueOf(entry.plan, member, target, resolved.facts);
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
    return this.transactions.run(async (transaction) => {
      const { rounds, ledgerWorkspaceIds } = await ticketRoundsOf(this.store, transaction, { ...input, asked: askedNumbersOf(input), targets });
      if (rounds.length === 0) return { planned: [], ledgerWorkspaceIds, facts: null };
      const states = await this.readStates(transaction, rounds, ledgerWorkspaceIds);
      const closed = input.purpose.kind === "closed";
      const planAll = (chosen: readonly TicketRound[], facts: TicketFacts | null) => chosen.map((round): PlannedRound => ({
        round, plan: planNoticeTickets({ ...round, state: states(round), closed, facts }),
      }));
      const first = planAll(rounds, null);
      const undecided = first.filter((entry) => entry.plan.unnumbered.size > 0);
      if (undecided.length === 0) return { planned: first, ledgerWorkspaceIds, facts: null };
      const facts = await this.readFacts(transaction, input.asOf, undecided, undecided.flatMap(({ round }) => states(round).tickets));
      const again = new Map(planAll(undecided.map((entry) => entry.round), facts).map((entry) => [entry.round, entry]));
      return { planned: first.map((entry) => again.get(entry.round) ?? entry), ledgerWorkspaceIds, facts };
    });
  }

  /** 공고마다의 번호와 보인 값이다. 모든 공고의 것을 한 번에 읽고 공고별로 나눈다. */
  private async readStates(
    transaction: Transaction, rounds: readonly TicketRound[], ledgerWorkspaceIds: readonly bigint[],
  ): Promise<(round: TicketRound) => TicketState> {
    const query: TicketStateQuery = { auctionAttemptIds: auctionsOf(rounds), supplierPartyIds: partiesOf(rounds), ledgerWorkspaceIds };
    const { tickets, shown } = await this.store.readState(transaction, query);
    const ticketsOf = groupedBy(tickets, (ticket) => ticket.auctionAttemptId);
    const shownOf = groupedBy(shown, (value) => value.auctionAttemptId);
    return ({ target }) => ({ tickets: ticketsOf.get(target.auctionAttemptId) ?? [], shown: shownOf.get(target.auctionAttemptId) ?? [] });
  }

  /** 새 번호를 정할 재료다. 번호를 주지 않는 공고뿐이면 차례에만 쓰는 지난 투찰은 읽지 않는다. */
  private async readFacts(
    transaction: Transaction, asOf: Temporal.Instant, undecided: readonly PlannedRound[], given: TicketState["tickets"],
  ): Promise<TicketFacts> {
    const rounds = undecided.map((entry) => entry.round);
    // 첫 번호를 받은 사업장이 자리에서 빠졌어도 뒤 사업장은 그 목록에서 이어 받는다(ADR 0148 결정 6).
    const bases = given.flatMap((ticket) => ticket.basisSupplierPartyId ?? []);
    const lists = await this.store.readLists(transaction, {
      auctionAttemptIds: auctionsOf(rounds), supplierPartyIds: distinct([...partiesOf(rounds), ...bases]),
    });
    const ordering = undecided.filter((entry) => [...entry.plan.unnumbered.values()].includes("unread")).map((entry) => entry.round);
    if (ordering.length === 0) return { lists, bidMonths: new Map() };
    const months = await this.store.readBidMonths(transaction, {
      supplierPartyIds: partiesOf(ordering),
      openedFrom: kstMonthStart(earliestCountedMonth(ordering, asOf)),
      openedBefore: asOf,
      areaIds: distinct(ordering.flatMap(({ notice }) => notice?.areaIds ?? [])),
      itemIds: distinct(ordering.flatMap(({ notice }) => notice?.itemIds ?? [])),
    });
    return { lists, bidMonths: groupedBy(months, (month) => month.supplierPartyId) };
  }

  /** 새 번호를 저장한다. 저장하지 못하면 그 공고들만 `unsaved`로 표시한다. 마감 뒤에는 저장하지 않는다. */
  private async saved(input: DecideAccountValuesInput, resolved: Resolved): Promise<Resolved> {
    const adding = resolved.planned.filter((entry) => entry.plan.added.length > 0);
    if (input.purpose.kind === "closed" || adding.length === 0) return resolved;
    const rounds = adding.map((entry) => entry.round);
    const written = await this.reads.read("split", () => this.transactions.run(async (transaction) => {
      await this.store.lock(transaction, auctionsOf(rounds));
      // 잠그기 전에 다른 요청이 저장했을 수 있어 다시 읽고 다시 정한다. 재료는 이 요청이 읽은 것을 그대로 쓴다.
      const states = await this.readStates(transaction, rounds, resolved.ledgerWorkspaceIds);
      const again = rounds.map((round): PlannedRound => ({
        round, plan: planNoticeTickets({ ...round, state: states(round), closed: false, facts: resolved.facts }),
      }));
      const tickets = again.flatMap((entry) => entry.plan.added);
      if (tickets.length > 0) await this.store.append(transaction, { assignedAt: input.asOf, tickets });
      return again;
    }));
    const after = new Map((written.ok ? written.value : adding.map((entry): PlannedRound => ({ ...entry, unsaved: true })))
      .map((entry) => [entry.round, entry]));
    return { ...resolved, planned: resolved.planned.map((entry) => after.get(entry.round) ?? entry) };
  }
}

/** 저장하지 못한 계획에서 이 사업장의 값이 새 번호에 달렸는가. */
function unsavedFor(plan: NoticePlan, businessNumber: string): boolean {
  return plan.unnumbered.has(businessNumber) || plan.added.some((ticket) => ticket.businessNumber === businessNumber);
}

/** 값을 묻는 사업장이다. 확장은 연 사업장 하나만 묻지만, 번호는 이 공고가 열린 모든 사업장에 함께 준다. */
function askedNumbersOf({ purpose, valued }: DecideAccountValuesInput): readonly string[] {
  return valued.businesses
    .filter((business) => purpose.kind !== "open" || purpose.businessIds.includes(business.registeredBusinessId))
    .map((business) => business.businessNumber);
}

/** 번호표로 답할 공고다. 자리 밖 공고는 마감 뒤에만 이미 받은 값을 찾으려고 묻는다. */
function targetOf(row: AccountValueAuction, closed: boolean): TicketTarget | null {
  const { auctionAttemptId, baseAmount, floorRate } = row.auction;
  const inSeat = row.access?.kind === "granted";
  if (baseAmount === null || floorRate !== LEARNED_PICK_FLOOR_RATE || !(inSeat || (closed && isOutOfSeat(row.access)))) return null;
  return { auctionAttemptId, baseAmount, floorRate, rule: row.rule, inSeat };
}

/** 번호를 주지 않는 공고(하한 88%, 자리 밖, 이용권 없음, 기초금액 없음)의 칸이다. 업체와 상관없이 같은 까닭이라 업체 결정을 넘기지 않는다. */
function valueWithoutTicket(row: AccountValueAuction): BusinessValueRecord {
  return businessValueFor({ auction: row.auction, business: { supplierPartyId: null }, access: row.access, learned: { kind: "off" }, rule: row.rule });
}

function auctionsOf(rounds: readonly TicketRound[]): readonly bigint[] {
  return rounds.map((round) => round.target.auctionAttemptId);
}

function partiesOf(rounds: readonly TicketRound[]): readonly bigint[] {
  return distinct(distinct(rounds.map((round) => round.members)).flatMap((members) => members.flatMap((member) => member.supplierPartyId ?? [])));
}

/** 지난 투찰을 읽기 시작할 달이다. 공고마다 세는 달을 모두 덮는다. 올라온 시각을 모르는 공고는 셀 달이 없어 읽는 날의 열두 달 앞을 넘지 않는다. */
function earliestCountedMonth(rounds: readonly TicketRound[], asOf: Temporal.Instant): KstMonth {
  return rounds.flatMap(({ notice }) => countingMonthsOf(notice?.postedAt ?? null)?.from ?? [])
    .reduce((earliest, month) => month < earliest ? month : earliest, shiftKstMonth(kstMonthOf(asOf), -12));
}

function distinct<Value>(values: readonly Value[]): readonly Value[] {
  return [...new Set(values)];
}
