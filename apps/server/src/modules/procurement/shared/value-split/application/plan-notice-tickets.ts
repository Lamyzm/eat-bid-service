/**
 * @module 책임: 공고 하나의 저장한 번호와 새로 저장할 번호, 번호를 주지 않은 까닭을 정한다(ADR 0148 결정 1·5·6·10, ADR 0155 결정 2·5·6). 읽고 잠그고
 * 쓰는 순서와 화면 칸은 모른다.
 *
 * 같은 입력이면 늘 같은 답이다. 잠그기 전에 한 번, 잠근 뒤 다시 읽은 번호로 한 번 부르므로 답이 요청의 순서에 매이면 안 된다.
 */
import { BID_POSITION_RULE, positionAmount } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { planTickets, TICKET_RULE_VERSION, type PlannedTicket, type TicketSource } from "../domain/plan-tickets";
import { fixedCellOf } from "../domain/ticket-fixing";
import { bidCountIn, countingMonthsOf, type FirmBidMonth, type TicketNotice } from "../domain/ticket-notice-fit";
import { byNumber, ticketOrder, type TicketContender } from "../domain/ticket-order";
import { amountKey } from "./account-values";
import { standingOf, type Standing, type TicketTarget } from "./standing-tickets";
import type { GroupMember } from "./ticket-group";
import type { NewTicket, ShownValue, StoredTicket, TicketList, TicketLists, TicketState } from "./ticket-store";
import { cellOf } from "./value-split-record";

/** 새 번호를 정하는 재료다. */
export interface TicketFacts {
  readonly lists: TicketLists;
  readonly bidMonths: ReadonlyMap<bigint, readonly FirmBidMonth[]>;
}

/**
 * 번호를 주지 않은 까닭이다.
 * - `unread`: 재료를 아직 읽지 않았다. 재료를 읽고 다시 부르면 다른 답이 나온다.
 * - `own`: 마감 뒤라 번호를 새로 주지 않는다. 그 업체가 원래 받을 값을 낸다.
 * - `calculating`: 그 사업장이나 같은 계정의 다른 사업장이 K2를 계산하는 중이다. 다른 값을 대신 굳히지 않는다.
 * - `no-rule-value`: 쓸 수 있는 K2가 없고 전국 규칙도 서지 않는 공고다.
 * - `no-room`: 금액이 겹치지 않는 칸이 남지 않았다.
 */
export type UnnumberedReason = "unread" | "own" | "calculating" | "no-rule-value" | "no-room";

export interface NoticePlan {
  /** 이 기초금액에서 사업자번호마다 낼 번호다. 새로 저장할 번호도 든다. */
  readonly tickets: ReadonlyMap<string, NewTicket>;
  readonly added: readonly NewTicket[];
  /** 번호 없이 마감까지 그대로 보일 값이다(ADR 0155 결정 6). */
  readonly shown: ReadonlyMap<string, ShownValue>;
  /** 물은 사업장 가운데 번호도 보인 값도 없는 곳이다. */
  readonly unnumbered: ReadonlyMap<string, UnnumberedReason>;
}

export interface NoticePlanInput {
  /** 이 공고의 번호를 나눠 받을 사업장 전부다. 묻는 계정의 것만이 아니다. */
  readonly members: readonly GroupMember[];
  readonly target: TicketTarget;
  /** 마감 뒤에는 읽지 않아 null이다. */
  readonly notice: TicketNotice | null;
  /** 이 공고의 번호와 보인 값이다. */
  readonly state: TicketState;
  /** 화면이 값을 묻는 사업장이다. */
  readonly asked: ReadonlySet<string>;
  /** 마감 뒤인가. 참이면 새 번호를 정하지 않는다. */
  readonly closed: boolean;
  readonly facts: TicketFacts | null;
}

export function planNoticeTickets(input: NoticePlanInput): NoticePlan {
  const { members, target, asked } = input;
  const standing = standingOf(input);
  const { takenCells, avoidCells } = standing;
  const amountOf = amountOfCell(target);
  const standingSeats = standing.seats.map((ticket) => ({ businessNumber: ticket.businessNumber, fixedCell: fixedCellOf(ticket) }));
  const carried = planTickets({ seats: standingSeats, source: null, takenCells, avoidCells, amountOf });
  const settled = new Set([...standing.settled.keys(), ...carried.map((ticket) => ticket.businessNumber), ...standing.shown.keys()]);
  const open = members.filter((member) => !settled.has(member.businessNumber));
  const decided = input.closed || open.length === 0 ? nothingToAdd(open, "own") : contendersOf(input, standing, open);
  const entitled = new Set(decided.contenders.map((entry) => entry.businessNumber));
  const seated = new Set(standingSeats.map((seat) => seat.businessNumber));
  const seats = [
    ...standingSeats.filter((seat) => settled.has(seat.businessNumber) || entitled.has(seat.businessNumber)),
    ...decided.contenders.filter((entry) => !seated.has(entry.businessNumber)).map(({ businessNumber }) => ({ businessNumber, fixedCell: null })),
  ];
  const planned = decided.source === null ? carried : planTickets({ seats, source: decided.source.values, takenCells, avoidCells, amountOf });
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

interface Contender extends TicketContender {
  /** 이 사업장을 기다리거나 기다리게 하는 계정이다. 두 계정이 등록한 번호는 먼저 등록한 계정의 사업장으로 센다. */
  readonly workspaceId: bigint;
  readonly list: TicketList;
}

type ReadyList = Extract<TicketList, { readonly kind: "ready" }> & { readonly cells: readonly number[] };

interface Decided {
  /** 새 번호를 받을 사업장이다. 차례대로다. */
  readonly contenders: readonly Contender[];
  readonly source: { readonly values: TicketSource; readonly list: ReadyList | null } | null;
  readonly reasons: ReadonlyMap<string, UnnumberedReason>;
}

const TOO_FEW_RECORDS: TicketList = { kind: "too-few-records" };
const WAITING: TicketList = { kind: "waiting" };

function nothingToAdd(open: readonly GroupMember[], reason: UnnumberedReason): Decided {
  return { contenders: [], source: null, reasons: new Map(open.map((member) => [member.businessNumber, reason])) };
}

/**
 * 번호가 없는 사업장의 차례와, 값을 고를 목록을 정한다.
 *
 * 계산을 기다리는 것은 계정 안에서만이다(ADR 0155 결정 5). 한 고객의 계산이 늦어도 다른 고객은 번호를 받고, 기다린 계정은 계산이 끝난 뒤 다음 번호를 받는다.
 * 같은 계정 안에서는 함께 기다린다. 먼저 끝난 사업장에 형제의 재료로 만든 값이 굳으면, 늦게 끝난 사업장이 자기 K2를 잃는다.
 */
function contendersOf(input: NoticePlanInput, standing: Standing, open: readonly GroupMember[]): Decided {
  const { target, notice, facts, members } = input;
  if (facts === null) return nothingToAdd(open, "unread");
  const lists = facts.lists.get(target.auctionAttemptId);
  if (notice === null || lists === undefined) return nothingToAdd(open, "calculating");

  const listOf = (supplierPartyId: bigint | null) => supplierPartyId === null ? TOO_FEW_RECORDS : lists.get(supplierPartyId) ?? WAITING;
  const bidCountOf = bidCountIn(notice, countingMonthsOf(notice.postedAt));
  const everyone = members.flatMap((member): readonly Contender[] => {
    const enteredAt = member.enteredAt(notice.postedAt);
    if (enteredAt === null) return [];
    const list = listOf(member.supplierPartyId);
    return [{
      businessNumber: member.businessNumber, workspaceId: member.workspaceId, list, enteredAt,
      hasList: readyList(list) !== null, bidCount: bidCountOf(facts.bidMonths.get(member.supplierPartyId ?? 0n) ?? []),
    }];
  });
  const unnumbered = new Set(open.map((member) => member.businessNumber));
  // 계산한 적 없는 업체는 형제를 기다리게 하지 않고 빠진다. 계산이 끝나면 다음 번호를 받는다.
  const ready = everyone.filter((entry) => unnumbered.has(entry.businessNumber) && entry.list.kind !== "waiting");
  const recorded = standing.basisSupplierPartyId === null ? null : listOf(standing.basisSupplierPartyId);
  const calculating = new Set(ready.filter((entry) => isPending(entry.list)).map((entry) => entry.workspaceId));
  // 첫 번호가 쓴 목록을 다시 계산하는 중이면 그 목록을 낸 계정만 기다린다. 다른 고객은 지금 있는 목록으로 받는다.
  if (recorded !== null && isPending(recorded)) {
    for (const member of members) if (member.supplierPartyId === standing.basisSupplierPartyId) calculating.add(member.workspaceId);
  }
  const contenders = ticketOrder(
    { auctionAttemptId: target.auctionAttemptId, postedAt: notice.postedAt }, ready.filter((entry) => !calculating.has(entry.workspaceId)),
  );
  const reasonsWith = (reason: UnnumberedReason, given: readonly Contender[]) => new Map<string, UnnumberedReason>([
    ...open.map((member) => [member.businessNumber, "calculating"] as const), ...given.map((entry) => [entry.businessNumber, reason] as const),
  ]);

  // 차례에 K2가 있는 사업장이 없으면 이 공고의 번호를 이미 받은 다른 사업장의 목록이라도 쓴다(ADR 0148 결정 1). 기다리는 계정의 목록은 쓰지 않는다.
  const others = everyone.filter((entry) => !contenders.includes(entry) && !calculating.has(entry.workspaceId))
    .sort((left, right) => right.bidCount - left.bidCount || byNumber(left, right));
  const list = (recorded === null ? null : readyList(recorded))
    ?? [...contenders, ...others].map((entry) => readyList(entry.list)).find((entry) => entry !== null) ?? null;
  if (list !== null) {
    const ownerNumber = members.find((member) => member.supplierPartyId === list.supplierPartyId)?.businessNumber ?? "";
    return { contenders, source: { list, values: { kind: "list", cells: list.cells, ownerNumber } }, reasons: reasonsWith("no-room", contenders) };
  }
  // 곧 K2가 생길 사업장이 있는 계정에는 전국 규칙을 먼저 굳히지 않는다.
  const soon = new Set(everyone.filter((entry) => entry.list.kind === "waiting" || isPending(entry.list)).map((entry) => entry.workspaceId));
  const ruled = contenders.filter((entry) => !soon.has(entry.workspaceId));
  const cells = target.rule?.state === "applicable" ? target.rule.positions.map((position) => cellOf(position.baseRelativeRate, target.floorRate)) : [];
  if (cells.length === 0) return { contenders: [], source: null, reasons: reasonsWith("no-rule-value", ruled) };
  return { contenders: ruled, source: { list: null, values: { kind: "rule", cells } }, reasons: reasonsWith("no-room", ruled) };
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

function ticketsOf(input: NoticePlanInput, standing: Standing, planned: readonly PlannedTicket[], decided: Decided): readonly NewTicket[] {
  const { target } = input;
  const members = new Map(input.members.map((member) => [member.businessNumber, member]));
  const counts = new Map(decided.contenders.map((entry) => [entry.businessNumber, entry.bidCount]));
  const seats = new Map(standing.seats.map((ticket) => [ticket.businessNumber, ticket]));
  let next = standing.nextSequence;
  return planned.map(({ businessNumber, cell, reason }): NewTicket => {
    const earlier = seats.get(businessNumber);
    const { workspaceId, registeredBusinessId } = members.get(businessNumber)!;
    return {
      auctionAttemptId: target.auctionAttemptId,
      workspaceId,
      businessNumber,
      registeredBusinessId,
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
