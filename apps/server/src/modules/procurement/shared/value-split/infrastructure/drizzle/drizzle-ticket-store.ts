/**
 * @module 책임: 번호표 port를 PostgreSQL 조회·잠금·INSERT로 구현하고, 읽은 줄을 도메인 값으로 닫는다(ADR 0148). SQL은 `ticket-queries.ts`와
 * `ticket-fact-queries.ts`가 소유한다. 저장한 번호를 고치거나 지우는 문장은 두지 않는다.
 */
import { baseRelativeBidRate, bidRate, canonicalDecimal, krw, Temporal, type BaseRelativeBidRate } from "@eatbid/domain";
import type { SQL } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import { LongComputation } from "../../../../../../platform/event-loop/long-computation";
import { kstMonth } from "../../../../domain/kst-month";
import { learnedPickVersion } from "../../../../domain/learned-pick-table";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type {
  AuctionSeenLine, NumberProfile, SeatAccount, ShownValue, StoredTicket, TicketList, TicketLists, TicketOpenings, TicketState, TicketStateQuery, TicketStore,
} from "../../application/ticket-store";
import type { FirmBidMonth, TicketNotice } from "../../domain/ticket-notice-fit";
import {
  firmBidMonthsQuery, ticketListsQuery, ticketNoticesQuery, ticketOpeningsQuery, type FirmBidMonthsRow, type TicketListRow, type TicketNoticeRow,
  type TicketOpeningsRow,
} from "./ticket-fact-queries";
import {
  firstTicketQuery, numberProfilesQuery, seenLinesQuery, storedTicketsQuery, ticketInsert, ticketLockQuery, ticketStateQuery,
  type FirstTicketRow, type NumberProfileRow, type SeatAccountRow, type SeenLineRow, type ShownValueRow, type StoredTicketRow, type TicketStateRow,
} from "./ticket-queries";

/** 한 문장에 넣을 번호 수다. 줄마다 값이 19개라 PostgreSQL의 문장당 파라미터 한도(65,535개)를 넘지 않게 나눈다. */
const ROWS_PER_INSERT = 2000;

export class DrizzleTicketStore implements TicketStore {
  async readOpenings(transaction: TransactionHandle, query: Parameters<TicketStore["readOpenings"]>[1]): Promise<TicketOpenings> {
    const [row] = await rowsOf<TicketOpeningsRow>(transaction, ticketOpeningsQuery(query));
    return { notices: new Map((row?.notices ?? []).map(noticeOf)), accounts: (row?.accounts ?? []).map(seatAccountOf) };
  }

  async readNumbers(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<readonly NumberProfile[]> {
    if (workspaceIds.length === 0) return [];
    return (await rowsOf<NumberProfileRow>(transaction, numberProfilesQuery(workspaceIds))).map((row) => ({
      businessNumber: row.business_number,
      supplierPartyId: optionalId(row.supplier_party_id),
      registrations: row.registrations.map((entry) => ({
        registeredBusinessId: bigintValue(entry.registered_business_id),
        workspaceId: bigintValue(entry.workspace_id),
        registeredAt: Temporal.Instant.from(entry.registered_at),
        active: entry.active,
      })),
    }));
  }

  async readState(transaction: TransactionHandle, query: TicketStateQuery): Promise<TicketState> {
    const [row] = await rowsOf<TicketStateRow>(transaction, ticketStateQuery(query));
    return { shown: (row?.shown ?? []).map(shownValueOf), tickets: (row?.tickets ?? []).map(ticketOf) };
  }

  async readTickets(
    transaction: TransactionHandle, query: Parameters<TicketStore["readTickets"]>[1], work = new LongComputation(),
  ): Promise<readonly StoredTicket[]> {
    return work.map(await rowsOf<StoredTicketRow>(transaction, storedTicketsQuery(query)), ticketOf);
  }

  async readSeenLines(
    transaction: TransactionHandle, query: Parameters<TicketStore["readSeenLines"]>[1], work = new LongComputation(),
  ): Promise<readonly AuctionSeenLine[]> {
    return work.map(await rowsOf<SeenLineRow>(transaction, seenLinesQuery(query)), (row) => ({
      auctionAttemptId: bigintValue(row.auction_attempt_id),
      supplierPartyId: optionalId(row.supplier_party_id),
      method: row.method,
      methodVersion: row.method_version,
      baseRelativeRate: rateOf(row.rate),
    }));
  }

  async firstTicketAt(transaction: TransactionHandle): Promise<Temporal.Instant | null> {
    const [first] = await rowsOf<FirstTicketRow>(transaction, firstTicketQuery());
    return optionalInstant(first?.assigned_at ?? null);
  }

  async readLists(transaction: TransactionHandle, query: Parameters<TicketStore["readLists"]>[1]): Promise<TicketLists> {
    const lists = new Map<bigint, Map<bigint, TicketList>>();
    for (const row of await rowsOf<TicketListRow>(transaction, ticketListsQuery(query))) {
      const auctionAttemptId = bigintValue(row.auction_attempt_id);
      const byFirm = lists.get(auctionAttemptId) ?? new Map<bigint, TicketList>();
      lists.set(auctionAttemptId, byFirm);
      byFirm.set(bigintValue(row.supplier_party_id), listOf(row));
    }
    // 업체로 이어진 사업장이 하나도 없으면 줄이 없다. 공고는 찾았으므로 빈 목록으로 둔다. 빠뜨리면 전국 규칙을 받을 사업장이 계산 중으로 남는다.
    if (query.supplierPartyIds.length === 0) for (const id of query.auctionAttemptIds) lists.set(id, new Map());
    return lists;
  }

  async readNotices(
    transaction: TransactionHandle, auctionAttemptIds: readonly bigint[], work = new LongComputation(),
  ): Promise<ReadonlyMap<bigint, TicketNotice>> {
    return new Map(await work.map(await rowsOf<TicketNoticeRow>(transaction, ticketNoticesQuery(auctionAttemptIds)), noticeOf));
  }

  async readBidMonths(
    transaction: TransactionHandle, query: Parameters<TicketStore["readBidMonths"]>[1], work = new LongComputation(),
  ): Promise<readonly FirmBidMonth[]> {
    if (query.supplierPartyIds.length === 0) return [];
    const found = await rowsOf<FirmBidMonthsRow>(transaction, firmBidMonthsQuery(query));
    return work.map(found.flatMap((row) => row.months.map((month) => ({ row, month }))), ({ row, month }) => ({
      supplierPartyId: bigintValue(row.supplier_party_id),
      openedMonth: kstMonth(month.opened_month),
      areaIds: month.area_ids?.map(bigintValue) ?? null,
      itemIds: month.item_ids?.map(bigintValue) ?? null,
      auctionCount: month.auction_count,
    }));
  }

  async lock(transaction: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<void> {
    await execute(transaction, ticketLockQuery(auctionAttemptIds));
  }

  async append(transaction: TransactionHandle, input: Parameters<TicketStore["append"]>[1]): Promise<void> {
    for (let start = 0; start < input.tickets.length; start += ROWS_PER_INSERT) {
      await execute(transaction, ticketInsert({ assignedAt: input.assignedAt, tickets: input.tickets.slice(start, start + ROWS_PER_INSERT) }));
    }
  }
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

async function rowsOf<Row>(transaction: TransactionHandle, query: SQL): Promise<readonly Row[]> {
  const result = await execute(transaction, query);
  return Array.isArray(result) ? result as Row[] : [];
}

function noticeOf(row: TicketNoticeRow): [bigint, TicketNotice] {
  return [bigintValue(row.auction_attempt_id), {
    postedAt: optionalInstant(row.posted_at),
    areaIds: row.area_ids.map(bigintValue),
    areaCodes: row.area_codes,
    itemIds: row.item_ids.map(bigintValue),
  }];
}

function seatAccountOf(row: SeatAccountRow): SeatAccount {
  return {
    workspaceId: bigintValue(row.workspace_id),
    trial: row.trial,
    areaCodes: row.area_codes,
    passes: row.passes.map((period) => ({ startsAt: Temporal.Instant.from(period.starts_at), endsAt: Temporal.Instant.from(period.ends_at) })),
  };
}

function listOf(row: TicketListRow): TicketList {
  // 이번 달 기록이 모자란 업체도 앞서 만든 목록은 그대로 쓴다(ADR 0148 결정 2). 새로 계산할 수는 없으므로 줄이 없거나 입력이 바뀐 공고를 기다리게 두지 않는다.
  if (row.multiple_ten_thousandths === null || row.inputs_same !== true) {
    if (!row.calculable || row.outcome === "below-memory-minimum") return { kind: "none" };
    return { kind: row.outcome === null ? "waiting" : "pending" };
  }
  if (row.model_sha256 === null || row.train_from_month === null || row.train_to_month === null || row.computed_at === null || row.memory_round_count === null) {
    throw new TypeError("값 줄에 모형이나 계산 근거가 없다");
  }
  return {
    kind: "ready",
    supplierPartyId: bigintValue(row.supplier_party_id),
    ownCell: row.multiple_ten_thousandths,
    cells: row.ticket_multiples,
    modelVersion: learnedPickVersion(row.model_sha256),
    trainingPeriod: `${row.train_from_month}~${row.train_to_month}`,
    memoryRounds: row.memory_round_count,
    computedAt: Temporal.Instant.from(row.computed_at),
  };
}

function ticketOf(row: StoredTicketRow): StoredTicket {
  return {
    ticketId: bigintValue(row.ticket_id),
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    workspaceId: bigintValue(row.workspace_id),
    businessNumber: row.business_number,
    registeredBusinessId: bigintValue(row.registered_business_id),
    baseAmount: krw(canonicalDecimal(row.base_amount, 2)),
    sequence: row.assignment_sequence,
    orderingBidCount: row.ordering_bid_count,
    floorRate: bidRate(canonicalDecimal(row.floor_rate, 3)),
    cell: row.multiple_ten_thousandths,
    amount: krw(canonicalDecimal(row.amount, 2)),
    reason: row.reason,
    method: row.method,
    methodVersion: row.method_version,
    basisPeriod: row.basis_period,
    basisObservedThrough: optionalInstant(row.basis_observed_through),
    basisCount: row.basis_count,
    basisSupplierPartyId: optionalId(row.basis_supplier_party_id),
  };
}

function shownValueOf(row: ShownValueRow): ShownValue {
  const auctionAttemptId = bigintValue(row.auction_attempt_id);
  const supplierPartyId = bigintValue(row.supplier_party_id);
  const first = rateOf(row.first_rate);
  const { method } = row;
  return {
    auctionAttemptId,
    supplierPartyId,
    method,
    baseRelativeRate: first,
    entry: {
      auctionAttemptId,
      supplierPartyId,
      method,
      methodVersion: row.method_version,
      floorRate: bidRate(canonicalDecimal(row.floor_rate, 3)),
      baseRelativeRates: row.second_rate === null ? [first] : [first, rateOf(row.second_rate)],
      singleBaseRelativeRate: row.single_rate === null ? null : rateOf(row.single_rate),
      basisPeriod: row.basis_period,
      basisObservedThrough: optionalInstant(row.basis_observed_through),
      basisCount: row.basis_count,
    },
  };
}

function rateOf(value: string): BaseRelativeBidRate {
  return baseRelativeBidRate(canonicalDecimal(value, 4));
}

function optionalId(value: string | null): bigint | null {
  return value === null ? null : bigintValue(value);
}

function optionalInstant(value: string | null): Temporal.Instant | null {
  return value === null ? null : Temporal.Instant.from(value);
}
