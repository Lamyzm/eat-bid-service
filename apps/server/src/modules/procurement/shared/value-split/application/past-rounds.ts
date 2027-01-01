/**
 * @module 책임: 이미 개찰한 공고 하나에서 묻는 계정의 업체마다 받은 번호와 재생 성적의 K2를 모으고, 값을 정하는 데 무엇을 더 읽어야 하는지 가려낸다
 * (ADR 0148 결정 9, ADR 0156). 칸과 낙찰을 정하는 규칙은 `past-value-split.ts`가 소유한다.
 */
import type { Money } from "@eatbid/domain";

import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import type { PastAccountRound, PastFirm, PastOwnValue, PastRoundValues, PastTicket } from "../domain/past-value-split";
import { byNumber } from "../domain/ticket-order";
import { cellValueOf } from "./cell-value";
import { basisSupplierOf, latestByNumber } from "./given-tickets";
import { isSeenTicket, type SeenLine } from "./seen-ticket";
import type { StoredTicket } from "./ticket-store";

/** 묻는 계정의 업체 하나다. */
export interface PastAccountFirm {
  readonly supplierPartyId: bigint;
  /** 업체 하나에 사업자번호가 둘일 수 있다. 첫 번호가 차례를 정하는 기준이다. */
  readonly businessNumbers: readonly string[];
}

/** 값을 물을 공고 하나다. */
export interface PastSplitTarget {
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  /** 재생 성적이 이 공고에 K2를 낸 업체와 그 값이다. */
  readonly own: ReadonlyMap<bigint, PastOwnValue>;
}

export interface PastRound {
  readonly target: PastSplitTarget;
  /** 값 목록은 아직 읽지 않아 비어 있다. */
  readonly account: PastAccountRound;
}

/** 이 계정의 사업장을 업체마다 모은다. 원본 업체로 이어지지 않은 번호는 투찰을 찾을 수 없어 뺀다. */
export function pastFirmsOf(businesses: readonly Pick<RegisteredBusinessRecord, "businessNumber" | "supplier">[]): readonly PastAccountFirm[] {
  const firms = new Map<bigint, string[]>();
  for (const { businessNumber, supplier } of [...businesses].sort(byNumber)) {
    if (supplier.kind !== "linked") continue;
    firms.set(supplier.supplierPartyId, [...firms.get(supplier.supplierPartyId) ?? [], businessNumber]);
  }
  return [...firms].map(([supplierPartyId, businessNumbers]) => ({ supplierPartyId, businessNumbers }));
}

/**
 * 이 공고에서 번호를 받은 업체 가운데 K2가 없는 곳이 있는가. 있으면 이 계정이 그 번호를 봤는지 읽어야 한다. K2가 없는 업체의 값은 번호에만 있어, 보지 않은
 * 번호까지 내면 다른 고객이 연 공고에만 값이 보인다.
 */
export function needsSeenLines(firms: readonly PastAccountFirm[], target: PastSplitTarget, tickets: readonly StoredTicket[]): boolean {
  const numbered = new Set(tickets.map((ticket) => ticket.businessNumber));
  return firms.some((firm) => !target.own.has(firm.supplierPartyId) && firm.businessNumbers.some((number) => numbered.has(number)));
}

/**
 * `tickets`는 이 공고에서 이 계정의 사업자번호들이 받은 번호이고 저장한 순서다. `seen`은 이 계정의 화면이 이 공고에서 보인 줄이다. K2가 없는 업체의 번호는
 * 그 줄이 있을 때만 값으로 낸다(ADR 0156 결정 9).
 */
export function pastRoundOf(
  firms: readonly PastAccountFirm[], target: PastSplitTarget, tickets: readonly StoredTicket[], seen: readonly SeenLine[],
): PastRound {
  const given = latestByNumber(tickets, target.baseAmount);
  const isSeen = (ticket: StoredTicket, supplierPartyId: bigint) => {
    const value = { method: ticket.method, baseRelativeRate: cellValueOf(ticket.cell, target.baseAmount).rate };
    return seen.some((line) => isSeenTicket(line, value, supplierPartyId));
  };
  return {
    target,
    account: {
      firms: firms.map(({ supplierPartyId, businessNumbers }): PastFirm => {
        const ticket = businessNumbers.flatMap((number) => given.get(number) ?? [])[0];
        const own = target.own.get(supplierPartyId) ?? null;
        return {
          supplierPartyId,
          businessNumber: businessNumbers[0]!,
          ticket: ticket !== undefined && (own !== null || isSeen(ticket, supplierPartyId)) ? ticketOf(ticket) : null,
          own,
          cells: null,
        };
      }),
      givenCells: [...given.values()].map((ticket) => ticket.cell),
      basisSupplierPartyId: basisSupplierOf(tickets),
    },
  };
}

function ticketOf(ticket: StoredTicket): PastTicket {
  return { cell: ticket.cell, modelId: ticket.method === "national-rule" ? "national" : "k2" };
}

/**
 * 공고 사실을 읽지 않아도 답을 아는 공고다. 값이 있을 업체가 없거나, 한 곳뿐이고 그 값이 재생 성적의 K2 그대로인 때다. 재생 성적의 낙찰 여부가 다른 업체의
 * 실제 투찰과 견준 것이라 그대로 쓴다. 답을 모르면 null이다.
 */
export function valuesWithoutNotice({ account }: PastRound): PastRoundValues | null {
  const [only, ...others] = account.firms.filter((firm) => firm.ticket !== null || firm.own !== null);
  if (only === undefined) return new Map();
  const { supplierPartyId, own, ticket } = only;
  if (others.length > 0 || own === null) return null;
  return ticket !== null && ticket.cell !== own.cell
    ? null
    : new Map([[supplierPartyId, { ...own, modelId: ticket?.modelId ?? "k2", ticketed: ticket !== null }]]);
}

/** 번호 없이 K2로 값을 정할 업체가 둘 이상이라 차례를 정해야 하는가. */
export function needsOrder({ account }: PastRound): boolean {
  return unticketed(account).length > 1;
}

/** 첫 업체의 K2만으로 답이 정해지지 않아 값 목록이 있어야 하는가. */
export function needsLists({ account }: PastRound): boolean {
  return unticketed(account).length > (account.givenCells.length === 0 ? 1 : 0);
}

function unticketed(account: PastAccountRound): readonly PastFirm[] {
  return account.firms.filter((firm) => firm.ticket === null && firm.own !== null);
}
