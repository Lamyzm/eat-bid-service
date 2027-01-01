/**
 * @module 책임: 저장한 번호 가운데 어느 것이 이 기초금액의 것인지, 이어 받을 목록이 누구의 것인지를 정한다(ADR 0148 결정 6·7). 앞으로 넣을 공고와 지난
 * 공고가 같은 규칙을 쓴다. 한쪽만 바뀌면 받은 값과 지난 값의 기준이 달라진다.
 */
import type { Money } from "@eatbid/domain";

import { amountKey } from "./account-values";
import type { StoredTicket } from "./ticket-store";

/** 가장 앞 차례가 쓴 값 목록의 업체다. 번호가 없거나 모두 전국 규칙이면 null이다. */
export function basisSupplierOf(tickets: readonly StoredTicket[]): bigint | null {
  const [first] = tickets.filter((ticket) => ticket.basisSupplierPartyId !== null).sort((left, right) => left.sequence - right.sequence);
  return first?.basisSupplierPartyId ?? null;
}

export function isAtBase(ticket: StoredTicket, baseAmount: Money): boolean {
  return amountKey(ticket.baseAmount) === amountKey(baseAmount);
}

/**
 * 사업자번호마다 이 기초금액에서 받은 번호다. 없으면 기초금액이 정정되기 전 마지막 번호이고, 배수는 그대로 이어진다. `tickets`는 저장한 순서라 뒤에 온 번호가
 * 앞 번호를 덮는다.
 */
export function latestByNumber(tickets: readonly StoredTicket[], baseAmount: Money): ReadonlyMap<string, StoredTicket> {
  return new Map([...tickets, ...tickets.filter((ticket) => isAtBase(ticket, baseAmount))].map((ticket) => [ticket.businessNumber, ticket]));
}
