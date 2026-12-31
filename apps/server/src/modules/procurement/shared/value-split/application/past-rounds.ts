/**
 * @module 책임: 이미 개찰한 공고 하나에서 묶음마다 받은 번호와 재생 성적의 K2를 모으고, 값을 정하는 데 무엇을 더 읽어야 하는지 가려낸다(ADR 0148 결정 9).
 * 칸과 낙찰을 정하는 규칙은 `past-value-split.ts`가 소유한다.
 */
import type { Money } from "@eatbid/domain";

import type { PastFirm, PastGroupRound, PastOwnValue, PastRoundValues, PastTicket } from "../domain/past-value-split";
import { byNumber } from "../domain/ticket-order";
import { amountKey } from "./account-values";
import type { TicketGroups } from "./ticket-group";
import type { StoredTicket } from "./ticket-store";

/** 한 요청이 묻는 묶음 하나다. 모든 공고에 같다. */
export interface PastGroup {
  readonly workspaceId: bigint;
  readonly firms: readonly PastGroupFirm[];
}

interface PastGroupFirm {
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
  readonly groups: readonly PastGroupRound[];
}

/** 원본 업체로 이어지지 않은 번호는 투찰을 찾을 수 없어 뺀다. 업체 하나가 두 묶음에 들면 투찰은 하나라 앞 묶음에만 둔다. */
export function pastGroupsOf(groups: TicketGroups["all"]): readonly PastGroup[] {
  const placed = new Set<bigint>();
  return groups.map(({ workspaceId, members }) => {
    const firms = new Map<bigint, string[]>();
    for (const { supplierPartyId, businessNumber } of [...members].sort(byNumber)) {
      if (supplierPartyId === null || placed.has(supplierPartyId)) continue;
      firms.set(supplierPartyId, [...firms.get(supplierPartyId) ?? [], businessNumber]);
    }
    for (const party of firms.keys()) placed.add(party);
    return { workspaceId, firms: [...firms].map(([supplierPartyId, businessNumbers]) => ({ supplierPartyId, businessNumbers })) };
  });
}

/** `tickets`는 이 공고에서 물은 묶음과 사업자번호의 번호 전부이고 저장한 순서다. */
export function pastRoundOf(groups: readonly PastGroup[], target: PastSplitTarget, tickets: readonly StoredTicket[]): PastRound {
  return {
    target,
    groups: groups.map((group): PastGroupRound => {
      const numbers = new Set(group.firms.flatMap((firm) => firm.businessNumbers));
      const relevant = tickets.filter((ticket) => ticket.workspaceId === group.workspaceId || numbers.has(ticket.businessNumber));
      const given = latestByNumber(relevant, target.baseAmount);
      const first = relevant
        .filter((ticket) => ticket.workspaceId === group.workspaceId && ticket.basisSupplierPartyId !== null)
        .sort((left, right) => left.sequence - right.sequence)[0];
      return {
        firms: group.firms.map(({ supplierPartyId, businessNumbers }): PastFirm => ({
          supplierPartyId,
          businessNumber: businessNumbers[0]!,
          ticket: ticketOf(businessNumbers.flatMap((number) => given.get(number) ?? [])[0]),
          own: target.own.get(supplierPartyId) ?? null,
          cells: null,
        })),
        givenCells: [...given.values()].map((ticket) => ticket.cell),
        basisSupplierPartyId: first?.basisSupplierPartyId ?? null,
      };
    }),
  };
}

/** 이 기초금액에서 받은 번호, 없으면 기초금액이 정정되기 전 마지막 번호다. 배수는 그대로 이어진다(결정 6). */
export function latestByNumber(tickets: readonly StoredTicket[], baseAmount: Money): ReadonlyMap<string, StoredTicket> {
  const atBase = tickets.filter((ticket) => amountKey(ticket.baseAmount) === amountKey(baseAmount));
  return new Map([...tickets, ...atBase].map((ticket) => [ticket.businessNumber, ticket]));
}

function ticketOf(ticket: StoredTicket | undefined): PastTicket | null {
  return ticket === undefined ? null : { cell: ticket.cell, modelId: ticket.method === "national-rule" ? "national" : "k2" };
}

/**
 * 공고 사실을 읽지 않아도 답을 아는 공고다. 값이 있을 업체가 없거나, 한 곳뿐이고 그 값이 재생 성적의 K2 그대로인 때다. 재생 성적의 낙찰 여부가 다른 업체의
 * 실제 투찰과 견준 것이라 그대로 쓴다. 답을 모르면 null이다.
 */
export function valuesWithoutNotice({ groups }: PastRound): PastRoundValues | null {
  const [only, ...others] = groups.flatMap((group) => group.firms
    .filter((firm) => firm.ticket !== null || firm.own !== null)
    .map((firm) => ({ firm, givenCells: group.givenCells })));
  if (only === undefined) return { values: new Map(), settled: true };
  const { firm: { supplierPartyId, own, ticket }, givenCells } = only;
  if (others.length > 0 || own === null) return null;
  // 번호가 없는데 이미 나간 칸이 있으면 묶음에서 빠진 사업장의 번호다. 그 칸을 비켜야 해서 자기 K2가 답이 아닐 수 있다.
  if (ticket === null ? givenCells.length > 0 : ticket.cell !== own.cell) return null;
  return { values: new Map([[supplierPartyId, { ...own, modelId: ticket?.modelId ?? "k2", ticketed: ticket !== null }]]), settled: true };
}

/** 번호 없이 K2로 값을 정할 업체가 둘 이상이라 차례를 정해야 하는가. */
export function needsOrder(round: PastRound): boolean {
  return round.groups.some((group) => unticketed(group).length > 1);
}

/** 첫 업체의 K2만으로 답이 정해지지 않아 값 목록이 있어야 하는가. */
export function needsLists(round: PastRound): boolean {
  return round.groups.some((group) => unticketed(group).length > (group.givenCells.length === 0 ? 1 : 0));
}

function unticketed(group: PastGroupRound): readonly PastFirm[] {
  return group.firms.filter((firm) => firm.ticket === null && firm.own !== null);
}
