/**
 * 번호표 관문(`DecideTicketValues`)을 DB 없이 돌리는 재료다. 메모리 저장소는 배정 표의 유일 제약을 그대로 지켜, 계산이 겹치는 번호를 내면 시험이 실패한다.
 */
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { kstMonth } from "../src/modules/procurement/domain/kst-month";
import { positionBids } from "../src/modules/procurement/domain/bid-position-rule";
import type { AccountValueAuction, DecideAccountValuesInput } from "../src/modules/procurement/shared/value-split/application/account-value-request";
import { DecideTicketValues } from "../src/modules/procurement/shared/value-split/application/decide-ticket-values";
import type {
  AuctionSeenLine, NewTicket, NumberProfile, SeatAccount, ShownValue, StoredTicket, TicketList, TicketLists, TicketOpenings, TicketState, TicketStateQuery, TicketStore,
} from "../src/modules/procurement/shared/value-split/application/ticket-store";
import type { FirmBidMonth, TicketNotice } from "../src/modules/procurement/shared/value-split/domain/ticket-notice-fit";
import type { TransactionHandle } from "../src/platform/database/unit-of-work";
import { valueReads } from "./value-reads.fixture";

export const TICKET_NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");
export const POSTED_AT = Temporal.Instant.from("2026-12-04T03:00:00Z");
export const AREA = 11n;
export const OTHER_AREA = 12n;
/** 두 지역의 eaT 참가제한지역 코드다. 시군구라 코드가 곧 자리로 고를 수 있는 지역이다. */
export const AREA_CODE = "15653";
export const OTHER_AREA_CODE = "15660";
const FAR_END = Temporal.Instant.from("2027-06-01T00:00:00Z");

/** 사업자번호 하나와 그 업체다. 이름과 번호는 지어낸 것이다. */
export interface TicketShop {
  readonly id: bigint;
  readonly number: string;
  readonly firm: bigint | null;
  /** 등록한 계정이다. 없으면 4다. */
  readonly workspaceId?: bigint;
  readonly registeredAt?: string;
}

export function shopOf(order: number, overrides: Partial<TicketShop> = {}): TicketShop {
  return { id: BigInt(20 + order), number: `91000000${String(order).padStart(2, "0")}`, firm: BigInt(500 + order), ...overrides };
}

/** 번호 하나를 등록한 기록들이다. 모두 지금 등록돼 있다. */
export function profileOf(registrations: readonly TicketShop[]): NumberProfile {
  return {
    businessNumber: registrations[0]!.number,
    supplierPartyId: registrations[0]!.firm,
    registrations: registrations.map((shop) => ({
      registeredBusinessId: shop.id, workspaceId: shop.workspaceId ?? 4n, registeredAt: Temporal.Instant.from(shop.registeredAt ?? "2026-10-01T00:00:00Z"),
      active: true,
    })),
  };
}

/** 9월부터 이용권이 있고 `AREA_CODE` 자리에 든 계정이다. */
export function seatAccountOf(workspaceId: bigint, overrides: Partial<SeatAccount> = {}): SeatAccount {
  return {
    workspaceId, trial: false, areaCodes: [AREA_CODE], passes: [{ startsAt: Temporal.Instant.from("2026-09-01T00:00:00Z"), endsAt: FAR_END }], ...overrides,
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
  /** 계정마다 화면에 보인 줄이다. */
  readonly seenLines: (AuctionSeenLine & { readonly workspaceId: bigint })[] = [];
  readonly notices = new Map<bigint, TicketNotice>();
  /** 업체마다의 K2 상태다. 공고마다 다르게 두려면 `listFor`를 바꾼다. */
  readonly lists = new Map<bigint, TicketList>();
  listFor: (auctionAttemptId: bigint, supplierPartyId: bigint) => TicketList = (_auction, firm) => this.lists.get(firm) ?? { kind: "waiting" };
  readonly bidMonths: FirmBidMonth[] = [];
  /** 이용권이 있고 자리에 든 계정이다. null이면 번호를 등록한 계정이 모두 이 지역 자리에 들었다. */
  seatAccounts: readonly SeatAccount[] | null = null;
  /** 자리에 든 체험 계정이다. 이 계정이 물을 때만 계정 목록에 든다. */
  trialAccount: SeatAccount | null = null;
  readonly calls = { openings: 0, numbers: 0, state: 0, lists: 0, notices: 0, bidMonths: 0, lock: 0, append: 0 };
  /** 지난 값이 부르는 읽기의 횟수다. */
  readonly pastCalls = { tickets: 0, first: 0, seen: 0 };
  /** 번호가 한 장이라도 있을 때 그 첫 시각이다. */
  firstAt = Temporal.Instant.from("2026-01-01T00:00:00Z");
  failing: Partial<Record<keyof MemoryTicketStore["calls"], boolean>> = {};
  /** 잠그는 순간에 다른 요청이 먼저 한 일을 흉내 낸다. */
  beforeLock: (() => Promise<void>) | null = null;

  constructor(public profiles: readonly NumberProfile[]) {}

  async readOpenings(_transaction: TransactionHandle, query: Parameters<TicketStore["readOpenings"]>[1]): Promise<TicketOpenings> {
    this.count("openings");
    return {
      notices: this.noticesOf(query.auctionAttemptIds),
      accounts: [...this.seatAccounts ?? this.registeringAccounts(), ...this.trialAccount !== null && this.trialAccount.workspaceId === query.workspaceId ? [this.trialAccount] : []],
    };
  }

  async readNumbers(_transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<readonly NumberProfile[]> {
    this.count("numbers");
    const trial = this.trialAccount?.workspaceId;
    return this.profiles
      .map((profile) => ({ ...profile, registrations: profile.registrations.filter((entry) => entry.workspaceId !== trial || workspaceIds.includes(entry.workspaceId)) }))
      .filter((profile) => profile.registrations.some((entry) => entry.active && workspaceIds.includes(entry.workspaceId)));
  }

  async readState(_transaction: TransactionHandle, query: TicketStateQuery): Promise<TicketState> {
    this.count("state");
    return {
      tickets: this.tickets.filter((ticket) => query.auctionAttemptIds.includes(ticket.auctionAttemptId)),
      shown: this.shown.filter((value) => query.auctionAttemptIds.includes(value.auctionAttemptId)),
    };
  }

  async readTickets(_transaction: TransactionHandle, query: Parameters<TicketStore["readTickets"]>[1]): Promise<readonly StoredTicket[]> {
    this.pastCalls.tickets += 1;
    return this.tickets.filter((ticket) => query.auctionAttemptIds.includes(ticket.auctionAttemptId) && query.businessNumbers.includes(ticket.businessNumber));
  }

  async readSeenLines(_transaction: TransactionHandle, query: Parameters<TicketStore["readSeenLines"]>[1]): Promise<readonly AuctionSeenLine[]> {
    this.pastCalls.seen += 1;
    return this.seenLines.filter((line) => line.workspaceId === query.workspaceId && query.auctionAttemptIds.includes(line.auctionAttemptId));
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
    return this.noticesOf(auctionAttemptIds);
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

  private registeringAccounts(): readonly SeatAccount[] {
    const workspaceIds = new Set(this.profiles.flatMap((profile) => profile.registrations.map((entry) => entry.workspaceId)));
    return [...workspaceIds].filter((workspaceId) => workspaceId !== this.trialAccount?.workspaceId).map((workspaceId) => seatAccountOf(workspaceId));
  }

  private noticesOf(auctionAttemptIds: readonly bigint[]): ReadonlyMap<bigint, TicketNotice> {
    return new Map(auctionAttemptIds.map((id) => [id, this.notices.get(id) ?? { postedAt: POSTED_AT, areaIds: [AREA], areaCodes: [AREA_CODE], itemIds: [] }]));
  }

  private insert(ticket: NewTicket): void {
    const sameBase = this.tickets.filter((entry) => entry.auctionAttemptId === ticket.auctionAttemptId && entry.baseAmount.amount === ticket.baseAmount.amount);
    if (sameBase.some((entry) => entry.businessNumber === ticket.businessNumber)) throw new Error("같은 번호가 둘째 장을 받았다");
    if (sameBase.some((entry) => entry.amount.amount === ticket.amount.amount)) throw new Error("한 공고에서 금액이 겹쳤다");
    if (sameBase.some((entry) => entry.sequence === ticket.sequence)) throw new Error("한 공고에서 순번이 겹쳤다");
    this.tickets.push({ ...ticket, ticketId: BigInt(this.tickets.length + 1) });
  }

  private count(call: keyof MemoryTicketStore["calls"]): void {
    this.calls[call] += 1;
    if (this.failing[call] === true) throw new Error(`${call} 실패`);
  }
}

/** 이 지역에 넣은 투찰이다. */
export const bidsOf = (firm: bigint, auctionCount: number, areaIds: readonly bigint[] = [AREA], month = "2026-10"): FirmBidMonth =>
  ({ supplierPartyId: firm, openedMonth: kstMonth(month), areaIds, itemIds: null, auctionCount });

/** 번호를 주기 전에 V6로 보여 화면 장부에 남은 값이다. */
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

/** 한 계정이 그 사업장들로 목록을 읽는 요청이다. */
export function ticketInput(
  shops: readonly TicketShop[],
  rows: readonly AccountValueAuction[],
  overrides: Partial<DecideAccountValuesInput> = {},
): DecideAccountValuesInput {
  const valued = {
    businesses: shops.map((shop, index) => ({ registeredBusinessId: shop.id, supplierPartyId: shop.firm, order: index + 1, businessNumber: shop.number })),
  };
  return { workspaceId: shops[0]?.workspaceId ?? 4n, asOf: TICKET_NOW, valued, rows, purpose: { kind: "list" }, ...overrides };
}
