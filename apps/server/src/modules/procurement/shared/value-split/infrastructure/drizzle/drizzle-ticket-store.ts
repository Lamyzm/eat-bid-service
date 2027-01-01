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
  NumberProfile, ShownValue, StoredTicket, TicketList, TicketLists, TicketQuery, TicketState, TicketStateQuery, TicketStore,
} from "../../application/ticket-store";
import type { FirmBidMonth, TicketNotice } from "../../domain/ticket-notice-fit";
import { numberGroupFactsOf } from "./drizzle-number-group-reader";
import {
  firmBidMonthsQuery, ticketListsQuery, ticketNoticesQuery, type FirmBidMonthsRow, type TicketListRow, type TicketNoticeRow,
} from "./ticket-fact-queries";
import {
  firstTicketQuery, numberProfilesQuery, shownValuesQuery, storedTicketsQuery, ticketInsert, ticketLockQuery,
  type FirstTicketRow, type NumberProfileRow, type ShownValueRow, type StoredTicketRow,
} from "./ticket-queries";

/** 한 문장에 넣을 번호 수다. 줄마다 값이 19개라 PostgreSQL의 문장당 파라미터 한도(65,535개)를 넘지 않게 나눈다. */
const ROWS_PER_INSERT = 2000;

export class DrizzleTicketStore implements TicketStore {
  async readNumbers(transaction: TransactionHandle, query: Parameters<TicketStore["readNumbers"]>[1]): Promise<readonly NumberProfile[]> {
    if (query.businessNumbers.length === 0) return [];
    const found = await rowsOf<NumberProfileRow>(transaction, numberProfilesQuery(query));
    const byNumber = new Map<string, NumberProfileRow[]>();
    for (const row of found) byNumber.set(row.business_number, [...byNumber.get(row.business_number) ?? [], row]);
    return [...numberGroupFactsOf(found)].map(([businessNumber, facts]): NumberProfile => {
      const entries = byNumber.get(businessNumber)!;
      const registered = entries.filter((row) => row.registered_business_id !== null);
      return {
        businessNumber,
        facts,
        supplierPartyId: optionalId(entries[0]!.supplier_party_id),
        passes: new Map(registered.map((row) => [bigintValue(row.workspace_id), (row.passes ?? []).map((period) => ({
          startsAt: Temporal.Instant.from(period.starts_at), endsAt: Temporal.Instant.from(period.ends_at),
        }))])),
        operatorAreaIds: new Map(registered.map((row) => [bigintValue(row.registered_business_id!), (row.operator_area_ids ?? []).map(bigintValue)])),
      };
    });
  }

  async readState(transaction: TransactionHandle, query: TicketStateQuery): Promise<TicketState> {
    const shown = await rowsOf<ShownValueRow>(transaction, shownValuesQuery(query));
    return { shown: shown.map(shownValueOf), tickets: await this.readTickets(transaction, query) };
  }

  async readTickets(transaction: TransactionHandle, query: TicketQuery, work = new LongComputation()): Promise<readonly StoredTicket[]> {
    return work.map(await rowsOf<StoredTicketRow>(transaction, storedTicketsQuery(query)), ticketOf);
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
    // 묶음에 업체로 이어진 사업장이 없으면 줄이 없다. 공고는 찾았으므로 빈 목록으로 둔다. 빠뜨리면 전국 규칙을 받을 묶음이 계산 중으로 남는다.
    if (query.supplierPartyIds.length === 0) for (const id of query.auctionAttemptIds) lists.set(id, new Map());
    return lists;
  }

  async readNotices(
    transaction: TransactionHandle, auctionAttemptIds: readonly bigint[], work = new LongComputation(),
  ): Promise<ReadonlyMap<bigint, TicketNotice>> {
    const found = await rowsOf<TicketNoticeRow>(transaction, ticketNoticesQuery(auctionAttemptIds));
    return new Map(await work.map(found, (row): [bigint, TicketNotice] => [bigintValue(row.auction_attempt_id), {
      postedAt: optionalInstant(row.posted_at), areaIds: row.area_ids.map(bigintValue), itemIds: row.item_ids.map(bigintValue),
    }]));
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
      firstOpenedAt: Temporal.Instant.from(month.first_opened_at),
    }));
  }

  async lock(transaction: TransactionHandle, query: Parameters<TicketStore["lock"]>[1]): Promise<void> {
    await execute(transaction, ticketLockQuery(query));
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

function listOf(row: TicketListRow): TicketList {
  if (row.outcome === null) return { kind: "waiting" };
  // 이번 달 기록이 모자란 업체도 앞서 만든 목록은 그대로 쓴다(ADR 0148 결정 2). 새로 계산할 수는 없으므로 줄이 없거나 입력이 바뀐 공고를 기다리게 두지 않는다.
  if (row.multiple_ten_thousandths === null || row.inputs_same !== true) {
    return { kind: row.outcome === "below-memory-minimum" ? "too-few-records" : "pending" };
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
