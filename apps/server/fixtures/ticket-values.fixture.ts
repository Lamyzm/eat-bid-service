/**
 * 번호표 관문(`DecideTicketValues`)을 DB 없이 돌리는 재료다. 메모리 저장소는 배정 표의 유일 제약 셋을 그대로 지켜, 계산이 겹치는 번호를 내면 시험이 실패한다.
 */
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { kstMonth } from "../src/modules/procurement/domain/kst-month";
import { positionBids } from "../src/modules/procurement/domain/bid-position-rule";
import type { WorkspaceLearnedPick } from "../src/modules/procurement/application/decide-learned-pick";
import type { AccountValueAuction, DecideAccountValuesInput } from "../src/modules/procurement/shared/value-split/application/account-value-request";
import { DecideTicketValues } from "../src/modules/procurement/shared/value-split/application/decide-ticket-values";
import type {
  NewTicket, NumberProfile, ShownValue, StoredTicket, TicketList, TicketLists, TicketQuery, TicketState, TicketStateQuery, TicketStore,
} from "../src/modules/procurement/shared/value-split/application/ticket-store";
import type { FirmBidMonth, TicketNotice } from "../src/modules/procurement/shared/value-split/domain/ticket-notice-fit";
import type { TransactionHandle } from "../src/platform/database/unit-of-work";
import { valueReads } from "./value-reads.fixture";

export const TICKET_NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");
export const POSTED_AT = Temporal.Instant.from("2026-12-04T03:00:00Z");
export const AREA = 11n;
export const OTHER_AREA = 12n;
const FAR_END = Temporal.Instant.from("2027-06-01T00:00:00Z");

/** 사업자번호 하나와 그 업체다. 이름과 번호는 지어낸 것이다. */
export interface TicketShop {
  readonly id: bigint;
  readonly number: string;
  readonly firm: bigint | null;
  /** 등록한 계정이다. 없으면 4다. */
  readonly workspaceId?: bigint;
  readonly registeredAt?: string;
  readonly operatorAreaIds?: readonly bigint[];
}

export function shopOf(order: number, overrides: Partial<TicketShop> = {}): TicketShop {
  return { id: BigInt(20 + order), number: `91000000${String(order).padStart(2, "0")}`, firm: BigInt(500 + order), ...overrides };
}

/** 번호 하나를 등록한 계정들이다. 이용권은 등록한 때부터 있다. */
export function profileOf(registrations: readonly TicketShop[], decidedWorkspaceId: bigint | null = null): NumberProfile {
  const entries = registrations.map((shop) => ({ shop, workspaceId: shop.workspaceId ?? 4n, at: Temporal.Instant.from(shop.registeredAt ?? "2026-10-01T00:00:00Z") }));
  return {
    businessNumber: registrations[0]!.number,
    facts: {
      decidedWorkspaceId,
      registrations: entries.map(({ shop, workspaceId, at }) => ({
        registeredBusinessId: shop.id, workspaceId, registeredAt: at, active: true, accountHasPass: true,
      })),
    },
    passes: new Map(entries.map(({ workspaceId }) => [workspaceId, [{ startsAt: Temporal.Instant.from("2026-09-01T00:00:00Z"), endsAt: FAR_END }]])),
    supplierPartyId: registrations[0]!.firm,
    operatorAreaIds: new Map(registrations.map((shop) => [shop.id, shop.operatorAreaIds ?? []])),
  };
}

/** 첫 칸에서 위로 15칸씩 떨어진 값 스무 개다. */
export function listOf(supplierPartyId: bigint, ownCell: number, overrides: Partial<Extract<TicketList, { kind: "ready" }>> = {}): TicketList {
  return {
    kind: "ready", supplierPartyId, ownCell, cells: Array.from({ length: 20 }, (_, index) => ownCell + index * 15),
    modelVersion: "0123456789ab", trainingPeriod: "2025-06~2026-11", memoryRounds: 300, computedAt: Temporal.Instant.from("2026-12-04T04:10:00Z"),
    ...overrides,
  };
}

export class MemoryTicketStore implements TicketStore {
  readonly tickets: StoredTicket[] = [];
  readonly shown: ShownValue[] = [];
  readonly notices = new Map<bigint, TicketNotice>();
  /** 업체마다의 K2 상태다. 공고마다 다르게 두려면 `listFor`를 바꾼다. */
  readonly lists = new Map<bigint, TicketList>();
  listFor: (auctionAttemptId: bigint, supplierPartyId: bigint) => TicketList = (_auction, firm) => this.lists.get(firm) ?? { kind: "waiting" };
  readonly bidMonths: FirmBidMonth[] = [];
  readonly calls = { numbers: 0, state: 0, lists: 0, notices: 0, bidMonths: 0, lock: 0, append: 0 };
  /** 지난 값이 부르는 읽기의 횟수다. */
  readonly pastCalls = { tickets: 0, first: 0 };
  /** 번호가 한 장이라도 있을 때 그 첫 시각이다. */
  firstAt = Temporal.Instant.from("2026-01-01T00:00:00Z");
  failing: Partial<Record<keyof MemoryTicketStore["calls"], boolean>> = {};
  /** 잠그는 순간에 다른 요청이 먼저 한 일을 흉내 낸다. */
  beforeLock: (() => Promise<void>) | null = null;

  constructor(public profiles: readonly NumberProfile[]) {}

  async readNumbers(): Promise<readonly NumberProfile[]> {
    this.count("numbers");
    return this.profiles;
  }

  async readState(_transaction: TransactionHandle, query: TicketStateQuery): Promise<TicketState> {
    this.count("state");
    return {
      tickets: this.ticketsOf(query),
      shown: this.shown.filter((value) => query.auctionAttemptIds.includes(value.auctionAttemptId) && query.supplierPartyIds.includes(value.supplierPartyId)),
    };
  }

  async readTickets(_transaction: TransactionHandle, query: TicketQuery): Promise<readonly StoredTicket[]> {
    this.pastCalls.tickets += 1;
    return this.ticketsOf(query);
  }

  async firstTicketAt(): Promise<Temporal.Instant | null> {
    this.pastCalls.first += 1;
    return this.tickets.length === 0 ? null : this.firstAt;
  }

  async readLists(_transaction: TransactionHandle, query: Parameters<TicketStore["readLists"]>[1]): Promise<TicketLists> {
    this.count("lists");
    return new Map(query.auctionAttemptIds.map((id) => [id, new Map(query.supplierPartyIds.map((firm) => [firm, this.listFor(id, firm)]))]));
  }

  async readNotices(_transaction: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, TicketNotice>> {
    this.count("notices");
    return new Map(auctionAttemptIds.map((id) => [id, this.notices.get(id) ?? { postedAt: POSTED_AT, areaIds: [AREA], itemIds: [] }]));
  }

  async readBidMonths(_transaction: TransactionHandle, query: Parameters<TicketStore["readBidMonths"]>[1]): Promise<readonly FirmBidMonth[]> {
    this.count("bidMonths");
    const asked = (ids: readonly bigint[] | null, among: readonly bigint[]) => ids?.filter((id) => among.includes(id)) ?? null;
    return this.bidMonths
      .filter((entry) => query.supplierPartyIds.includes(entry.supplierPartyId))
      .map((entry) => ({ ...entry, areaIds: asked(entry.areaIds, query.areaIds), itemIds: asked(entry.itemIds, query.itemIds) }));
  }

  async lock(): Promise<void> {
    this.count("lock");
    const before = this.beforeLock;
    this.beforeLock = null;
    await before?.();
  }

  async append(_transaction: TransactionHandle, input: Parameters<TicketStore["append"]>[1]): Promise<void> {
    this.count("append");
    for (const ticket of input.tickets) this.insert(ticket);
  }

  private ticketsOf(query: TicketQuery): readonly StoredTicket[] {
    return this.tickets.filter((ticket) => query.auctionAttemptIds.includes(ticket.auctionAttemptId)
      && (query.groupWorkspaceIds.includes(ticket.workspaceId) || query.businessNumbers.includes(ticket.businessNumber)));
  }

  private insert(ticket: NewTicket): void {
    const sameBase = this.tickets.filter((entry) => entry.auctionAttemptId === ticket.auctionAttemptId && entry.baseAmount.amount === ticket.baseAmount.amount);
    const inGroup = sameBase.filter((entry) => entry.workspaceId === ticket.workspaceId);
    if (sameBase.some((entry) => entry.businessNumber === ticket.businessNumber)) throw new Error("같은 번호가 둘째 장을 받았다");
    if (inGroup.some((entry) => entry.amount.amount === ticket.amount.amount)) throw new Error("한 묶음에서 금액이 겹쳤다");
    if (inGroup.some((entry) => entry.sequence === ticket.sequence)) throw new Error("한 묶음에서 순번이 겹쳤다");
    this.tickets.push({ ...ticket, ticketId: BigInt(this.tickets.length + 1) });
  }

  private count(call: keyof MemoryTicketStore["calls"]): void {
    this.calls[call] += 1;
    if (this.failing[call] === true) throw new Error(`${call} 실패`);
  }
}

/** 이 지역에 넣은 투찰이다. */
export const bidsOf = (firm: bigint, auctionCount: number, areaIds: readonly bigint[] = [AREA], month = "2026-10"): FirmBidMonth =>
  ({ supplierPartyId: firm, openedMonth: kstMonth(month), areaIds, itemIds: null, auctionCount, firstOpenedAt: Temporal.Instant.from(`${month}-02T02:00:00Z`) });

/** 공고가 올라온 뒤에 이 지역에 처음 넣은 투찰이다. */
export const laterBidOf = (firm: bigint, firstOpenedAt: string): FirmBidMonth =>
  ({ ...bidsOf(firm, 1, [AREA], "2026-12"), firstOpenedAt: Temporal.Instant.from(firstOpenedAt) });

/** 켜기 전에 V6로 보여 화면 장부에 남은 값이다. */
export function shownValueOf(auctionAttemptId: bigint, supplierPartyId: bigint, rate: string): ShownValue {
  const baseRelativeRate = baseRelativeBidRate(canonicalDecimal(rate, 4));
  return {
    auctionAttemptId, supplierPartyId, method: "segment-pick", baseRelativeRate,
    entry: {
      auctionAttemptId, supplierPartyId, method: "segment-pick", methodVersion: "2026-12-20", floorRate: bidRate(canonicalDecimal("90.000", 3)),
      baseRelativeRates: [baseRelativeRate], singleBaseRelativeRate: baseRelativeRate, basisPeriod: "2026-09~2026-11", basisObservedThrough: null, basisCount: 90,
    },
  };
}

export function ticketAccountValues(store: TicketStore, reads = valueReads()): DecideTicketValues {
  return new DecideTicketValues({ run: (work) => work({} as TransactionHandle) }, store, reads);
}

/** 하한 90% 공고 한 줄이다. */
export function ticketRow(auctionAttemptId: bigint, baseAmount = "10000000", floorRate = "90.000"): AccountValueAuction {
  const auction = { auctionAttemptId, baseAmount: krw(canonicalDecimal(`${baseAmount}.00`, 2)), floorRate: bidRate(canonicalDecimal(floorRate, 3)) };
  return {
    auction,
    access: { kind: "granted" },
    rule: positionBids({ ...auction, participation: { bidCount: 12, observedAt: TICKET_NOW }, deadlineAt: TICKET_NOW.add({ hours: 5 }) }),
  };
}

/** 한 계정이 그 사업장들로 목록을 읽는 요청이다. 관문은 계정의 사업장 목록만 쓰고 다른 값 재료는 보지 않는다. */
export function ticketInput(
  shops: readonly TicketShop[],
  rows: readonly AccountValueAuction[],
  overrides: Partial<DecideAccountValuesInput> = {},
): DecideAccountValuesInput {
  const valued: WorkspaceLearnedPick = {
    businesses: shops.map((shop, index) => ({ registeredBusinessId: shop.id, supplierPartyId: shop.firm, order: index + 1, businessNumber: shop.number })),
    firms: new Map(),
    rounds: null,
  };
  return { workspaceId: shops[0]?.workspaceId ?? 4n, asOf: TICKET_NOW, valued, rows, purpose: { kind: "list" }, ...overrides };
}
