/**
 * @module 책임: 공고 하나에서 이미 정해진 것(저장한 번호, 받아 둔 차례, 번호를 주기 전에 보인 값)을 읽은 줄에서 가려낸다(ADR 0148 결정 6·7,
 * ADR 0155 결정 6·11). 새 번호를 정하는 규칙은 `plan-notice-tickets.ts`가 소유한다.
 */
import type { BaseRelativeBidRate, BidRate, Money } from "@eatbid/domain";

import { scaled, type BidPositionResult } from "../../../domain/bid-position-rule";
import { fixedCellOf } from "../domain/ticket-fixing";
import { basisSupplierOf, isAtBase, latestByNumber } from "./given-tickets";
import type { GroupMember } from "./ticket-group";
import type { ShownValue, StoredTicket, TicketState } from "./ticket-store";

/** 번호를 물을 수 있는 공고다. 하한 90%이고 기초금액과 이용권이 있다. */
export interface TicketTarget {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly floorRate: BidRate;
  readonly rule: BidPositionResult | null;
  /** 묻는 계정의 자리에 열린 공고인가. 거짓인 공고는 마감 뒤에만 묻고, 이미 받은 값만 낸다. */
  readonly inSeat: boolean;
}

export interface Standing {
  /** 이 기초금액에 저장했고 값이 고정된 번호다. 지금 자리에서 빠진 사업장의 번호도 든다. */
  readonly settled: ReadonlyMap<string, StoredTicket>;
  /** 받은 차례는 있는데 이 기초금액의 값이 아직 없는 사업장의 번호다. 기초금액이 정정됐거나 값이 고정되지 않았다. 차례대로다. */
  readonly seats: readonly StoredTicket[];
  readonly nextSequence: number;
  /** 번호를 주기 전에 화면이 보인 값이다. 그 값을 본 사업자번호만 마감까지 그대로 본다. */
  readonly shown: ReadonlyMap<string, ShownValue>;
  /** 이 공고에서 이미 나간 칸이다. 지금 자리에서 빠진 사업장이 받은 배수도 든다. 그 값으로 이미 넣었을 수 있다. */
  readonly takenCells: readonly number[];
  /** 번호를 주기 전에 누구에게든 보인 칸이다. 이 공고의 번호를 나눠 받지 않는 업체가 본 칸도 든다. 새 번호는 이 칸도 비켜 간다. */
  readonly avoidCells: readonly number[];
  /** 가장 앞 차례가 쓴 값 목록의 업체다. 뒤에 들어온 사업장도 같은 목록에서 이어 받는다. */
  readonly basisSupplierPartyId: bigint | null;
}

/** `state`는 이 공고의 번호와 보인 값만 든다. */
export function standingOf({ members, target, state }: {
  readonly members: readonly GroupMember[];
  readonly target: TicketTarget;
  readonly state: TicketState;
}): Standing {
  const numbers = new Set(members.map((member) => member.businessNumber));
  // 두 번 정정된 공고에서도 마지막 배수가 남는다.
  const given = latestByNumber(state.tickets, target.baseAmount);
  const settled = new Map([...given].filter(([, ticket]) => isAtBase(ticket, target.baseAmount) && fixedCellOf(ticket) !== null));
  const waiting = [...given.values()].filter((ticket) => !settled.has(ticket.businessNumber));
  // 번호를 받은 업체의 장부 줄은 그 번호의 값이다.
  const numbered = new Set(members.flatMap((member) => given.has(member.businessNumber) && member.supplierPartyId !== null ? [member.supplierPartyId] : []));
  const before = new Map(state.shown.filter((value) => !numbered.has(value.supplierPartyId)).map((value) => [value.supplierPartyId, value]));
  const shown = new Map(members.flatMap((member) => {
    const value = member.supplierPartyId === null ? undefined : before.get(member.supplierPartyId);
    return value === undefined ? [] : [[member.businessNumber, value] as const];
  }));
  return {
    settled,
    seats: waiting.filter((ticket) => numbers.has(ticket.businessNumber)).sort((left, right) => left.sequence - right.sequence),
    nextSequence: Math.max(0, ...state.tickets.map((ticket) => ticket.sequence)) + 1,
    shown,
    takenCells: [...settled.values(), ...waiting.filter((ticket) => !numbers.has(ticket.businessNumber))].map((ticket) => ticket.cell),
    avoidCells: [...before.values()].map((value) => nearestCellOf(value.baseRelativeRate, target.floorRate)),
    basisSupplierPartyId: basisSupplierOf(state.tickets),
  };
}

/** 화면에 보인 %의 칸이다. 보인 뒤에 하한율이 정정된 공고는 칸에 딱 떨어지지 않는다. 그 한 줄 때문에 공고 전체를 읽지 못함으로 닫지 않게 가까운 칸을 쓴다. */
function nearestCellOf(rate: BaseRelativeBidRate, floorRate: BidRate): number {
  const floor = scaled(floorRate, 3);
  return Number((scaled(rate, 4) * 1000n * 2n + floor) / (floor * 2n));
}
