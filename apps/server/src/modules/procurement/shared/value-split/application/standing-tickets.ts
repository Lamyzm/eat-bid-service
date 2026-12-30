/**
 * @module 책임: 공고 하나에서 묶음에 이미 정해진 것(저장한 번호, 받아 둔 차례, 켜기 전에 보인 값)을 읽은 줄에서 가려낸다(ADR 0148 결정 4·6·10).
 * 새 번호를 정하는 규칙은 `plan-group-tickets.ts`가 소유한다.
 */
import type { BaseRelativeBidRate, BidRate, Money } from "@eatbid/domain";

import { positionAmount, scaled, type BidPositionResult } from "../../../domain/bid-position-rule";
import { multipleText } from "../../../domain/market-position-pick";
import { fixedCellOf } from "../domain/ticket-fixing";
import { amountKey } from "./account-values";
import type { TicketGroup } from "./ticket-group";
import type { NewTicket, ShownValue, StoredTicket, TicketState } from "./ticket-store";

/** 번호를 줄 수 있는 공고다: 하한 90%, 기초금액 있음, 이용권 있음. */
export interface TicketTarget {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly floorRate: BidRate;
  readonly rule: BidPositionResult | null;
}

export interface Standing {
  /** 이 기초금액에 저장했고 값이 고정된 번호다. */
  readonly settled: ReadonlyMap<string, StoredTicket>;
  /**
   * 이 공고의 번호를 다른 묶음에서 받아 둔 사업장이다. 운영자가 묶음을 옮겨도 이미 정한 공고의 번호는 그 묶음의 것이라(결정 4), 기초금액이 정정되면
   * 같은 묶음·차례·배수로 금액만 다시 만든다.
   */
  readonly moved: readonly NewTicket[];
  /** 이 묶음에서 받은 차례는 있는데 이 기초금액의 값이 아직 없는 번호다. 기초금액이 정정됐거나 값이 고정되지 않았다. 차례대로다. */
  readonly seats: readonly StoredTicket[];
  readonly nextSequence: number;
  readonly shown: ReadonlyMap<string, ShownValue>;
  /** 켜기 전에 본 공고다. 이 묶음이 준 번호가 하나도 없고 보인 값이 있다. 다른 묶음에서 번호를 받은 사업장이 옮겨 와도 달라지지 않는다. */
  readonly beforeSwitch: boolean;
  /** 이 묶음이 준 칸이다. 묶음에서 빠진 사업장이 받은 배수도 든다. 그 값으로 이미 넣었을 수 있다. */
  readonly takenCells: readonly number[];
  /** 이 묶음의 사업장이 다른 묶음에서 받았거나 켜기 전에 본 칸이다. 새 번호는 이 칸도 비켜 간다. */
  readonly avoidCells: readonly number[];
  /** 가장 앞 차례가 쓴 값 목록의 업체다. 뒤에 들어온 사업장도 같은 목록에서 이어 받는다. */
  readonly basisSupplierPartyId: bigint | null;
}

export function standingOf({ group, target, state }: {
  readonly group: TicketGroup;
  readonly target: TicketTarget;
  readonly state: TicketState;
}): Standing {
  const members = new Set(group.members.map((member) => member.businessNumber));
  const relevant = state.tickets.filter((ticket) => ticket.auctionAttemptId === target.auctionAttemptId
    && (ticket.workspaceId === group.workspaceId || members.has(ticket.businessNumber)));
  const inGroup = (ticket: StoredTicket) => ticket.workspaceId === group.workspaceId;
  const atBase = (ticket: StoredTicket) => amountKey(ticket.baseAmount) === amountKey(target.baseAmount);
  const current = new Map(relevant.filter(atBase).map((ticket) => [ticket.businessNumber, ticket]));
  // 저장한 순서로 읽으므로 뒤 줄이 앞 줄을 덮어, 두 번 정정된 공고에서도 마지막 배수가 남는다.
  const earlier = new Map(relevant.filter((ticket) => !current.has(ticket.businessNumber)).map((ticket) => [ticket.businessNumber, ticket]));
  const settled = new Map([...current].filter(([, ticket]) => !inGroup(ticket) || fixedCellOf(ticket) !== null));
  const waiting = [...current.values(), ...earlier.values()].filter((ticket) => !settled.has(ticket.businessNumber));
  const byParty = new Map(state.shown
    .filter((value) => value.auctionAttemptId === target.auctionAttemptId)
    .map((value) => [value.supplierPartyId, value]));
  const shown = new Map(group.members.flatMap((member) => {
    const numbered = current.has(member.businessNumber) || earlier.has(member.businessNumber);
    const value = member.supplierPartyId === null || numbered ? undefined : byParty.get(member.supplierPartyId);
    return value === undefined ? [] : [[member.businessNumber, value] as const];
  }));
  const own = relevant.filter(inGroup);
  const first = own.filter((ticket) => ticket.basisSupplierPartyId !== null).sort((left, right) => left.sequence - right.sequence)[0];
  return {
    settled,
    moved: waiting.filter((ticket) => !inGroup(ticket)).map((ticket) => recarried(ticket, target)),
    seats: waiting.filter((ticket) => inGroup(ticket) && members.has(ticket.businessNumber)).sort((left, right) => left.sequence - right.sequence),
    nextSequence: Math.max(0, ...own.map((ticket) => ticket.sequence)) + 1,
    shown,
    beforeSwitch: own.length === 0 && shown.size > 0,
    takenCells: [
      ...[...settled.values()].filter(inGroup),
      ...waiting.filter((ticket) => inGroup(ticket) && !members.has(ticket.businessNumber)),
    ].map((ticket) => ticket.cell),
    avoidCells: [
      ...[...settled.values(), ...waiting].filter((ticket) => !inGroup(ticket)).map((ticket) => ticket.cell),
      ...[...shown.values()].map((value) => nearestCellOf(value.baseRelativeRate, target.floorRate)),
    ],
    basisSupplierPartyId: first?.basisSupplierPartyId ?? null,
  };
}

function recarried({ ticketId: _, ...ticket }: StoredTicket, target: TicketTarget): NewTicket {
  const { baseAmount, floorRate } = target;
  return { ...ticket, baseAmount, floorRate, amount: positionAmount(baseAmount, floorRate, multipleText(ticket.cell)), reason: "carried" };
}

/** 화면에 보인 %의 칸이다. 보인 뒤에 하한율이 정정된 공고는 칸에 딱 떨어지지 않는다. 그 한 줄 때문에 공고 전체를 읽지 못함으로 닫지 않게 가까운 칸을 쓴다. */
function nearestCellOf(rate: BaseRelativeBidRate, floorRate: BidRate): number {
  const floor = scaled(floorRate, 3);
  return Number((scaled(rate, 4) * 1000n * 2n + floor) / (floor * 2n));
}
