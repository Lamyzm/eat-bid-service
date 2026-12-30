/**
 * @module 책임: 공고 하나에서 묶음 하나의 저장한 번호와 새로 저장할 번호, 번호를 주지 않은 까닭을 정한다(ADR 0148 결정 1·5·6·10). 읽고 잠그고 쓰는
 * 순서와 화면 칸은 모른다.
 *
 * 같은 입력이면 늘 같은 답이다. 잠그기 전에 한 번, 잠근 뒤 다시 읽은 번호로 한 번 부르므로 답이 요청의 순서에 매이면 안 된다.
 */
import type { BaseRelativeBidRate, BidRate, Money } from "@eatbid/domain";

import { BID_POSITION_RULE, positionAmount, scaled, type BidPositionResult } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { planTickets, TICKET_RULE_VERSION, type PlannedTicket, type TicketSource } from "../domain/plan-tickets";
import { fixedCellOf } from "../domain/ticket-fixing";
import { noticeFitOf, type FirmBidMonth, type NoticeFit, type TicketNotice } from "../domain/ticket-notice-fit";
import { byNumber, ticketOrder, type TicketContender } from "../domain/ticket-order";
import type { AccountValuePurpose } from "./account-value-request";
import { amountKey } from "./account-values";
import type { GroupMember, TicketGroup } from "./ticket-group";
import type { NewTicket, ShownValue, StoredTicket, TicketList, TicketLists, TicketState } from "./ticket-store";
import { cellOf } from "./value-split-record";

/** 번호를 줄 수 있는 공고다: 하한 90%, 기초금액 있음, 이용권 있음. */
export interface TicketTarget {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly floorRate: BidRate;
  readonly rule: BidPositionResult | null;
}

/** 새 번호를 정하는 재료다. */
export interface TicketFacts {
  readonly lists: TicketLists;
  readonly notices: ReadonlyMap<bigint, TicketNotice>;
  readonly bidMonths: ReadonlyMap<bigint, readonly FirmBidMonth[]>;
}

/**
 * 번호를 주지 않은 까닭이다.
 * - `unread`: 재료를 아직 읽지 않았다. 재료를 읽고 다시 부르면 다른 답이 나온다.
 * - `own`: 번호를 주지 않는 공고다(켜기 전에 본 공고, 마감 뒤). 그 업체가 원래 받을 값을 낸다.
 * - `calculating`: K2를 계산하는 중이다. 다른 값을 대신 굳히지 않는다.
 * - `out-of-area`: 넣을 수 없는 지역의 사업장을 목록에서 물었다. 공고를 열면 뒤 번호를 준다.
 * - `no-rule-value`: 묶음에 K2가 없고 전국 규칙도 서지 않는 공고다.
 * - `no-room`: 금액이 겹치지 않는 칸이 남지 않았다.
 */
export type UnnumberedReason = "unread" | "own" | "calculating" | "out-of-area" | "no-rule-value" | "no-room";

export interface GroupPlan {
  /** 이 기초금액에서 사업자번호마다 낼 번호다. 새로 저장할 번호도 든다. */
  readonly tickets: ReadonlyMap<string, NewTicket>;
  readonly added: readonly NewTicket[];
  /** 번호 없이 마감까지 그대로 보일 값이다(결정 10). */
  readonly shown: ReadonlyMap<string, ShownValue>;
  /** 물은 사업장 가운데 번호도 보인 값도 없는 곳이다. */
  readonly unnumbered: ReadonlyMap<string, UnnumberedReason>;
}

export interface GroupPlanInput {
  readonly group: TicketGroup;
  readonly target: TicketTarget;
  readonly state: TicketState;
  /** 화면이 값을 묻는 사업장이다. */
  readonly asked: ReadonlySet<string>;
  readonly purpose: AccountValuePurpose["kind"];
  readonly facts: TicketFacts | null;
}

export function planGroupTickets(input: GroupPlanInput): GroupPlan {
  const { group, target, asked } = input;
  const standing = standingOf(input);
  const carried = planTickets({
    seats: standing.seats, source: null, takenCells: standing.takenCells, amountOf: amountOfCell(target),
  });
  const settled = new Set([...standing.settled.keys(), ...carried.map((ticket) => ticket.businessNumber), ...standing.shown.keys()]);
  const open = group.members.filter((member) => !settled.has(member.businessNumber));
  const decided = open.length === 0 ? NOTHING_TO_ADD : contendersOf(input, standing, open);
  const seats = [
    ...standing.seats,
    ...decided.contenders.filter((entry) => !standing.sequences.has(entry.businessNumber)).map(({ businessNumber }) => ({ businessNumber, fixedCell: null })),
  ];
  const planned = decided.source === null
    ? carried
    : planTickets({ seats, source: decided.source.values, takenCells: standing.takenCells, amountOf: amountOfCell(target) });
  const added = ticketsOf(input, standing, planned, decided);
  const tickets = new Map([...standing.settled, ...added.map((ticket) => [ticket.businessNumber, ticket] as const)]);
  const reasonOf = (businessNumber: string): UnnumberedReason => decided.reasons.get(businessNumber) ?? "no-room";
  return {
    tickets,
    added,
    shown: standing.shown,
    unnumbered: new Map(open.flatMap(({ businessNumber }) =>
      asked.has(businessNumber) && !tickets.has(businessNumber) ? [[businessNumber, reasonOf(businessNumber)] as const] : [])),
  };
}

/** 이 공고에서 이미 정해진 것이다. */
interface Standing {
  /** 이 기초금액에 저장했고 값이 고정된 번호다. */
  readonly settled: ReadonlyMap<string, StoredTicket>;
  /** 받은 차례는 있는데 이 기초금액의 값이 아직 없는 번호다. 기초금액이 정정됐거나 값이 고정되지 않았다. 차례대로다. */
  readonly seats: readonly { readonly businessNumber: string; readonly fixedCell: number | null }[];
  readonly from: ReadonlyMap<string, StoredTicket>;
  /** `seats`의 사업장이 이 묶음에서 받은 차례다. 다른 묶음에서 받은 번호는 null이라 다음 차례를 받는다. */
  readonly sequences: ReadonlyMap<string, number | null>;
  readonly nextSequence: number;
  readonly shown: ReadonlyMap<string, ShownValue>;
  readonly beforeSwitch: boolean;
  /** 이미 나간 칸이다. 묶음에서 빠진 사업장이 받은 배수와 켜기 전에 보인 배수도 든다 — 그 값으로 이미 넣었을 수 있다. */
  readonly takenCells: readonly number[];
  /** 가장 앞 차례가 쓴 값 목록의 업체다. 뒤에 들어온 사업장도 같은 목록에서 이어 받는다. */
  readonly basisSupplierPartyId: bigint | null;
}

function standingOf({ group, target, state }: GroupPlanInput): Standing {
  const members = new Map(group.members.map((member) => [member.businessNumber, member]));
  const relevant = state.tickets.filter((ticket) => ticket.auctionAttemptId === target.auctionAttemptId
    && (ticket.workspaceId === group.workspaceId || members.has(ticket.businessNumber)));
  const atBase = (ticket: StoredTicket) => amountKey(ticket.baseAmount) === amountKey(target.baseAmount);
  const current = new Map(relevant.filter(atBase).map((ticket) => [ticket.businessNumber, ticket]));
  // 저장한 순서로 읽으므로 뒤 줄이 앞 줄을 덮어, 두 번 정정된 공고에서도 마지막 배수가 남는다.
  const earlier = new Map(relevant.filter((ticket) => !current.has(ticket.businessNumber)).map((ticket) => [ticket.businessNumber, ticket]));
  const settled = new Map([...current].filter(([, ticket]) => fixedCellOf(ticket) !== null));
  const from = new Map([...current, ...earlier].filter(([number]) => !settled.has(number) && members.has(number)));
  const sequenceOf = (ticket: StoredTicket) => ticket.workspaceId === group.workspaceId ? ticket.sequence : null;
  const seats = [...from.values()].sort((left, right) =>
    (sequenceOf(left) ?? Infinity) - (sequenceOf(right) ?? Infinity) || (left.ticketId < right.ticketId ? -1 : 1));
  const byParty = new Map(state.shown
    .filter((value) => value.auctionAttemptId === target.auctionAttemptId)
    .map((value) => [value.supplierPartyId, value]));
  const numbered = new Set([...current.keys(), ...earlier.keys()]);
  const shown = new Map(group.members.flatMap((member) => {
    const value = member.supplierPartyId === null || numbered.has(member.businessNumber) ? undefined : byParty.get(member.supplierPartyId);
    return value === undefined ? [] : [[member.businessNumber, value] as const];
  }));
  const inGroup = relevant.filter((ticket) => ticket.workspaceId === group.workspaceId);
  const first = [...inGroup].filter((ticket) => ticket.basisSupplierPartyId !== null).sort((left, right) => left.sequence - right.sequence)[0];
  return {
    settled,
    seats: seats.map((ticket) => ({ businessNumber: ticket.businessNumber, fixedCell: fixedCellOf(ticket) })),
    from,
    sequences: new Map(seats.map((ticket) => [ticket.businessNumber, sequenceOf(ticket)])),
    nextSequence: Math.max(0, ...inGroup.map((ticket) => ticket.sequence)) + 1,
    shown,
    beforeSwitch: relevant.length === 0 && shown.size > 0,
    takenCells: [
      ...[...settled.values()].map((ticket) => ticket.cell),
      ...[...earlier.values()].filter((ticket) => !members.has(ticket.businessNumber)).map((ticket) => ticket.cell),
      ...[...shown.values()].map((value) => nearestCellOf(value.baseRelativeRate, target.floorRate)),
    ],
    basisSupplierPartyId: first?.basisSupplierPartyId ?? null,
  };
}

/** 화면에 보인 %의 칸이다. 보인 뒤에 하한율이 정정된 공고는 칸에 딱 떨어지지 않는다. 그 한 줄 때문에 공고 전체를 읽지 못함으로 닫지 않게 가까운 칸을 쓴다. */
function nearestCellOf(rate: BaseRelativeBidRate, floorRate: BidRate): number {
  const floor = scaled(floorRate, 3);
  return Number((scaled(rate, 4) * 1000n * 2n + floor) / (floor * 2n));
}

interface Contender extends TicketContender {
  readonly member: GroupMember;
  readonly fit: NoticeFit;
  readonly list: TicketList;
}

type ReadyList = Extract<TicketList, { readonly kind: "ready" }> & { readonly cells: readonly number[] };

interface Decided {
  /** 새 번호를 받을 사업장이다. 차례대로다. */
  readonly contenders: readonly Contender[];
  readonly source: { readonly values: TicketSource; readonly list: ReadyList | null } | null;
  readonly reasons: ReadonlyMap<string, UnnumberedReason>;
}

const NOTHING_TO_ADD: Decided = { contenders: [], source: null, reasons: new Map() };
const TOO_FEW_RECORDS: TicketList = { kind: "too-few-records" };
const WAITING: TicketList = { kind: "waiting" };

/** 번호가 없는 사업장의 차례와, 값을 고를 목록을 정한다. */
function contendersOf(input: GroupPlanInput, standing: Standing, open: readonly GroupMember[]): Decided {
  const { group, target, asked, purpose, facts } = input;
  const all = (reason: UnnumberedReason): Decided => ({
    contenders: [], source: null, reasons: new Map(open.map((member) => [member.businessNumber, reason])),
  });
  if (purpose === "closed" || standing.beforeSwitch) return all("own");
  if (facts === null) return all("unread");
  const notice = facts.notices.get(target.auctionAttemptId);
  const lists = facts.lists.get(target.auctionAttemptId);
  if (notice === undefined || lists === undefined) return all("calculating");

  const listOf = (supplierPartyId: bigint | null) => supplierPartyId === null ? TOO_FEW_RECORDS : lists.get(supplierPartyId) ?? WAITING;
  const contenderOf = (member: GroupMember): readonly Contender[] => {
    const enteredAt = member.enteredAt(notice.postedAt);
    if (enteredAt === null) return [];
    const list = listOf(member.supplierPartyId);
    const fit = noticeFitOf(notice, facts.bidMonths.get(member.supplierPartyId ?? 0n) ?? [], member.operatorAreaIds);
    return [{ businessNumber: member.businessNumber, member, enteredAt, list, fit, hasList: readyList(list) !== null, bidCount: fit.bidCount }];
  };
  const everyone = group.members.flatMap(contenderOf);
  const waitingForNumber = new Set(open.map((member) => member.businessNumber));
  const candidates = everyone.filter((entry) => waitingForNumber.has(entry.businessNumber));
  // 넣을 수 없는 지역의 사업장은 차례에 넣지 않는다. 공고를 직접 열었거나, 공고가 올라온 뒤 이 지역에 넣기 시작한 사업장에는 뒤 번호를 준다.
  const askedLater = (entry: Contender) => !entry.fit.inOrder && asked.has(entry.businessNumber) && (purpose === "open" || entry.fit.inAreaNow);
  const entitled = candidates.filter((entry) => entry.fit.inOrder || askedLater(entry));
  const reasons = new Map<string, UnnumberedReason>(open.map((member) => [member.businessNumber, "calculating"]));
  for (const entry of candidates) if (!entitled.includes(entry)) reasons.set(entry.businessNumber, "out-of-area");
  const none: Decided = { contenders: [], source: null, reasons };

  // 계산한 적 없는 업체는 형제를 기다리게 하지 않고 빠진다. 계산이 끝나면 다음 번호를 받는다.
  const ready = entitled.filter((entry) => entry.list.kind !== "waiting");
  if (ready.length === 0 && standing.seats.length === 0) return none;
  // 이 공고의 목록이 아직 없으면 아무에게도 주지 않는다. 목록 없이 주면 다른 값이 마감까지 굳는다.
  if (ready.some((entry) => isPending(entry.list))) return none;
  const inOrder = ticketOrder({ auctionAttemptId: target.auctionAttemptId, postedAt: notice.postedAt }, ready.filter((entry) => entry.fit.inOrder));
  const contenders = [...inOrder, ...ready.filter((entry) => !entry.fit.inOrder).sort(byNumber)];

  const recorded = standing.basisSupplierPartyId === null ? null : listOf(standing.basisSupplierPartyId);
  if (recorded !== null && isPending(recorded)) return none;
  // 차례에 K2가 있는 사업장이 없으면 묶음의 다른 사업장이 가진 목록이라도 쓴다(결정 1).
  const others = everyone.filter((entry) => !contenders.includes(entry)).sort((left, right) => right.bidCount - left.bidCount || byNumber(left, right));
  const list = (recorded === null ? null : readyList(recorded))
    ?? [...contenders, ...others].map((entry) => readyList(entry.list)).find((entry) => entry !== null) ?? null;
  if (list !== null) {
    const owner = group.members.find((member) => member.supplierPartyId === list.supplierPartyId);
    return { contenders, source: { list, values: { kind: "list", cells: list.cells, ownerNumber: owner?.businessNumber ?? "" } }, reasons: withoutRoom(reasons, contenders) };
  }
  // 묶음에 곧 K2가 생길 사업장이 있으면 전국 규칙을 먼저 굳히지 않는다.
  if (everyone.some((entry) => entry.list.kind === "waiting" || isPending(entry.list))) return none;
  const cells = target.rule?.state === "applicable" ? target.rule.positions.map((position) => cellOf(position.baseRelativeRate, target.floorRate)) : [];
  if (cells.length === 0) {
    return { ...none, reasons: new Map([...reasons, ...contenders.map((entry) => [entry.businessNumber, "no-rule-value"] as const)]) };
  }
  return { contenders, source: { list: null, values: { kind: "rule", cells } }, reasons: withoutRoom(reasons, contenders) };
}

function withoutRoom(reasons: ReadonlyMap<string, UnnumberedReason>, contenders: readonly Contender[]): ReadonlyMap<string, UnnumberedReason> {
  return new Map([...reasons, ...contenders.map((entry) => [entry.businessNumber, "no-room"] as const)]);
}

function readyList(list: TicketList): ReadyList | null {
  return list.kind === "ready" && list.cells !== null ? { ...list, cells: list.cells } : null;
}

/** 목록 없이 K2 하나만 적힌 줄은 목록을 모르는 값 작업이 쓴 것이다. 다음 회차가 목록을 채울 때까지 계산 중으로 본다. */
function isPending(list: TicketList): boolean {
  return list.kind === "pending" || (list.kind === "ready" && list.cells === null);
}

function amountOfCell(target: TicketTarget): (cell: number) => string {
  return (cell) => amountKey(positionAmount(target.baseAmount, target.floorRate, multipleText(cell)));
}

function ticketsOf(input: GroupPlanInput, standing: Standing, planned: readonly PlannedTicket[], decided: Decided): readonly NewTicket[] {
  const { group, target } = input;
  const members = new Map(group.members.map((member) => [member.businessNumber, member]));
  const counts = new Map(decided.contenders.map((entry) => [entry.businessNumber, entry.bidCount]));
  let next = standing.nextSequence;
  return planned.map(({ businessNumber, cell, reason }): NewTicket => {
    const earlier = standing.from.get(businessNumber);
    return {
      auctionAttemptId: target.auctionAttemptId,
      workspaceId: group.workspaceId,
      businessNumber,
      registeredBusinessId: members.get(businessNumber)!.registeredBusinessId,
      baseAmount: target.baseAmount,
      sequence: standing.sequences.get(businessNumber) ?? next++,
      orderingBidCount: earlier?.orderingBidCount ?? counts.get(businessNumber) ?? 0,
      floorRate: target.floorRate,
      cell,
      amount: positionAmount(target.baseAmount, target.floorRate, multipleText(cell)),
      reason,
      ...(reason === "carried" ? basisCarriedFrom(earlier!) : basisOf(decided.source!.list, reason)),
    };
  });
}

type TicketBasis = Pick<NewTicket, "method" | "methodVersion" | "basisPeriod" | "basisObservedThrough" | "basisCount" | "basisSupplierPartyId">;

function basisCarriedFrom(ticket: StoredTicket): TicketBasis {
  const { method, methodVersion, basisPeriod, basisObservedThrough, basisCount, basisSupplierPartyId } = ticket;
  return { method, methodVersion, basisPeriod, basisObservedThrough, basisCount, basisSupplierPartyId };
}

/** 첫 칸이 아닌 값에는 규칙 버전을 붙인다. 모형이 그 업체에 직접 고른 값과 섞어 세지 않게 하려는 것이다. */
function basisOf(list: ReadyList | null, reason: PlannedTicket["reason"]): TicketBasis {
  const versionOf = (version: string) => reason === "own" ? version : `${version}+${TICKET_RULE_VERSION}`;
  if (list === null) {
    return {
      method: "national-rule", methodVersion: versionOf(BID_POSITION_RULE.version),
      basisPeriod: null, basisObservedThrough: null, basisCount: null, basisSupplierPartyId: null,
    };
  }
  return {
    method: "learned",
    methodVersion: versionOf(list.modelVersion),
    basisPeriod: list.trainingPeriod,
    basisObservedThrough: list.computedAt,
    basisCount: list.memoryRounds,
    basisSupplierPartyId: list.supplierPartyId,
  };
}
