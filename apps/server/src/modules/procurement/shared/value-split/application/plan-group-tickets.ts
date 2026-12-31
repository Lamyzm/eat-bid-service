/**
 * @module 책임: 공고 하나에서 묶음 하나의 저장한 번호와 새로 저장할 번호, 번호를 주지 않은 까닭을 정한다(ADR 0148 결정 1·5·6·10). 읽고 잠그고 쓰는
 * 순서와 화면 칸은 모른다.
 *
 * 같은 입력이면 늘 같은 답이다. 잠그기 전에 한 번, 잠근 뒤 다시 읽은 번호로 한 번 부르므로 답이 요청의 순서에 매이면 안 된다.
 */
import { Temporal } from "@eatbid/domain";

import { BID_POSITION_RULE, positionAmount } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { planTickets, TICKET_RULE_VERSION, type PlannedTicket, type TicketSource } from "../domain/plan-tickets";
import { fixedCellOf } from "../domain/ticket-fixing";
import { noticeFitOf, type FirmBidMonth, type TicketNotice } from "../domain/ticket-notice-fit";
import { byNumber, ticketOrder, type TicketContender } from "../domain/ticket-order";
import type { AccountValuePurpose } from "./account-value-request";
import { amountKey } from "./account-values";
import { standingOf, type Standing, type TicketTarget } from "./standing-tickets";
import type { GroupMember, TicketGroup } from "./ticket-group";
import type { NewTicket, ShownValue, StoredTicket, TicketList, TicketLists, TicketState } from "./ticket-store";
import { cellOf } from "./value-split-record";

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
  const { takenCells, avoidCells, moved } = standing;
  const standingSeats = standing.seats.map((ticket) => ({ businessNumber: ticket.businessNumber, fixedCell: fixedCellOf(ticket) }));
  const carried = planTickets({ seats: standingSeats, source: null, takenCells, avoidCells, amountOf: amountOfCell(target) });
  const settled = new Set([
    ...standing.settled.keys(), ...moved.map((ticket) => ticket.businessNumber), ...carried.map((ticket) => ticket.businessNumber), ...standing.shown.keys(),
  ]);
  const open = group.members.filter((member) => !settled.has(member.businessNumber));
  const decided = open.length === 0 ? NOTHING_TO_ADD : contendersOf(input, standing, open);
  const seated = new Set(standingSeats.map((seat) => seat.businessNumber));
  const seats = [
    ...standingSeats,
    ...decided.contenders.filter((entry) => !seated.has(entry.businessNumber)).map(({ businessNumber }) => ({ businessNumber, fixedCell: null })),
  ];
  const planned = decided.source === null
    ? carried
    : planTickets({ seats, source: decided.source.values, takenCells, avoidCells, amountOf: amountOfCell(target) });
  const added = [...moved, ...ticketsOf(input, standing, planned, decided)];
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

interface Contender extends TicketContender {
  readonly member: GroupMember;
  readonly inArea: boolean;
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
  const fitOf = noticeFitOf(notice);
  const contenderOf = (member: GroupMember): readonly Contender[] => {
    const enteredAt = member.enteredAt(notice.postedAt);
    if (enteredAt === null) return [];
    const list = listOf(member.supplierPartyId);
    const { bidCount, inAreaSince } = fitOf(facts.bidMonths.get(member.supplierPartyId ?? 0n) ?? [], member.operatorAreaIds);
    return [{
      businessNumber: member.businessNumber, member, list, bidCount, inArea: inAreaSince !== null, hasList: readyList(list) !== null,
      enteredAt: inAreaSince === null || inAreaSince === "posted" ? enteredAt : laterOf(enteredAt, inAreaSince),
    }];
  };
  const everyone = group.members.flatMap(contenderOf);
  const waitingForNumber = new Set(open.map((member) => member.businessNumber));
  const candidates = everyone.filter((entry) => waitingForNumber.has(entry.businessNumber));
  // 넣을 수 없는 지역의 사업장은 차례에 넣지 않고, 그 사업장에서 공고를 직접 열었을 때만 뒤 번호를 준다.
  const opened = (entry: Contender) => purpose === "open" && asked.has(entry.businessNumber);
  const entitled = candidates.filter((entry) => entry.inArea || opened(entry));
  const reasons = new Map<string, UnnumberedReason>(open.map((member) => [member.businessNumber, "calculating"]));
  for (const entry of candidates) if (!entitled.includes(entry)) reasons.set(entry.businessNumber, "out-of-area");
  const none: Decided = { contenders: [], source: null, reasons };

  // 계산한 적 없는 업체는 형제를 기다리게 하지 않고 빠진다. 계산이 끝나면 다음 번호를 받는다.
  const ready = entitled.filter((entry) => entry.list.kind !== "waiting");
  if (ready.length === 0 && standing.seats.length === 0) return none;
  // 이 공고의 목록이 아직 없으면 아무에게도 주지 않는다. 목록 없이 주면 다른 값이 마감까지 굳는다.
  if (ready.some((entry) => isPending(entry.list))) return none;
  const inOrder = ticketOrder({ auctionAttemptId: target.auctionAttemptId, postedAt: notice.postedAt }, ready.filter((entry) => entry.inArea));
  const contenders = [...inOrder, ...ready.filter((entry) => !entry.inArea).sort(byNumber)];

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

function laterOf(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(left, right) < 0 ? right : left;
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
  const seats = new Map(standing.seats.map((ticket) => [ticket.businessNumber, ticket]));
  let next = standing.nextSequence;
  return planned.map(({ businessNumber, cell, reason }): NewTicket => {
    const earlier = seats.get(businessNumber);
    return {
      auctionAttemptId: target.auctionAttemptId,
      workspaceId: group.workspaceId,
      businessNumber,
      registeredBusinessId: members.get(businessNumber)!.registeredBusinessId,
      baseAmount: target.baseAmount,
      sequence: earlier?.sequence ?? next++,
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
