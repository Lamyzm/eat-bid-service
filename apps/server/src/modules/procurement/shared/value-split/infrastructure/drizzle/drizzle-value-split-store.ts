/**
 * @module 책임: 값 나누기 배정 port를 `app.value_split_assignment`의 조회·잠금·INSERT로 구현한다(ADR 0141). 고치거나 지우는 문장은 두지 않는다.
 */
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { bigintArrayLiteral, textArrayLiteral } from "../../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import type { StoredValueSplitAssignment, ValueSplitQuery, ValueSplitState, ValueSplitStore } from "../../application/value-split-store";

type StateRow = Readonly<{
  /** 배정 줄이 아니라 "이미 본 공고" 표지면 null이다. */
  assignment_id: string | null;
  auction_attempt_id: string;
  workspace_id: string;
  registered_business_id: string;
  business_number: string;
  base_amount: string;
  assignment_sequence: number;
  floor_rate: string;
  multiple_ten_thousandths: number;
  amount: string;
  reason: StoredValueSplitAssignment["reason"];
  method: StoredValueSplitAssignment["method"];
  method_version: string;
  basis_period: string | null;
  basis_observed_through: string | null;
  basis_count: number | null;
  basis_supplier_party_id: string | null;
}>;

// 시각을 UTC 글자로 좁혀 받는다. driver의 시간 표현을 다룰 수 있는 파일은 `drizzle-auction-reader.ts` 하나다(AGENTS 17).
const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

/** 한 문장에 넣을 배정 줄 수다. 줄마다 값이 17개라 PostgreSQL의 문장당 파라미터 한도(65,535개)를 넘지 않게 나눈다. */
const ROWS_PER_INSERT = 2000;

export class DrizzleValueSplitStore implements ValueSplitStore {
  async read(transaction: TransactionHandle, query: ValueSplitQuery): Promise<ValueSplitState> {
    const result = await execute(transaction, valueSplitStateQuery(query));
    const rows = Array.isArray(result) ? result as StateRow[] : [];
    return {
      assignments: rows.flatMap((row) => row.assignment_id === null ? [] : [assignmentOf(row, row.assignment_id)]),
      shownAuctionIds: new Set(rows.filter((row) => row.assignment_id === null).map((row) => bigintValue(row.auction_attempt_id))),
    };
  }

  async lock(transaction: TransactionHandle, query: Pick<ValueSplitQuery, "workspaceId" | "businessNumbers">): Promise<void> {
    // 계정 열쇠를 먼저, 사업자번호 열쇠를 글자 순으로 얻는다. 이름 공간 문자열을 섞어 다른 advisory lock과 겹치지 않게 한다.
    const keys = [
      `value_split:workspace:${query.workspaceId}`,
      ...[...new Set(query.businessNumbers)].sort().map((number) => `value_split:number:${number}`),
    ];
    await execute(transaction, sql`
      select pg_advisory_xact_lock(hashtextextended(lock_key.value, 0))
        from (
          select entry.value
            from unnest(${textArrayLiteral(keys)}::text[]) with ordinality as entry(value, position)
           order by entry.position
          offset 0
        ) lock_key`);
  }

  async append(transaction: TransactionHandle, input: Parameters<ValueSplitStore["append"]>[1]): Promise<void> {
    for (let start = 0; start < input.assignments.length; start += ROWS_PER_INSERT) {
      await execute(transaction, insertOf({ ...input, assignments: input.assignments.slice(start, start + ROWS_PER_INSERT) }));
    }
  }
}

function execute(transaction: TransactionHandle, query: SQL): Promise<unknown> {
  return (transactionDatabase(transaction) as AuctionReadDatabase).execute(query);
}

/** 배정 줄과 "이 계정이 업체 값을 이미 본 공고" 표지를 한 문장으로 읽는다. 업체 값이 아닌 계정 줄(전국 규칙·아침 갱신)은 표지로 세지 않는다. */
export function valueSplitStateQuery(query: ValueSplitQuery): SQL {
  const auctions = sql`${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[]`;
  return sql`
    select assignment.value_split_assignment_id::text as assignment_id,
           assignment.auction_attempt_id::text as auction_attempt_id,
           assignment.workspace_id::text as workspace_id,
           assignment.registered_business_id::text as registered_business_id,
           registration.business_number,
           assignment.base_amount::text as base_amount,
           assignment.assignment_sequence,
           assignment.floor_rate::text as floor_rate,
           assignment.multiple_ten_thousandths,
           assignment.amount::text as amount,
           assignment.reason, assignment.method, assignment.method_version, assignment.basis_period,
           to_char(assignment.basis_observed_through at time zone 'utc', ${UTC_INSTANT_FORMAT}) as basis_observed_through,
           assignment.basis_count,
           assignment.basis_supplier_party_id::text as basis_supplier_party_id,
           assignment.value_split_assignment_id as sort_id
      from app.value_split_assignment assignment
      join app.registered_business registration on registration.registered_business_id = assignment.registered_business_id
     where assignment.auction_attempt_id = any(${auctions})
       and (assignment.workspace_id = ${query.workspaceId}::bigint
            or registration.business_number = any(${textArrayLiteral(query.businessNumbers)}::text[]))
    union all
    select null, shown.auction_attempt_id::text, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null
      from (
        select distinct record.auction_attempt_id
          from app.bid_display_record record
         where record.workspace_id = ${query.workspaceId}::bigint
           and record.auction_attempt_id = any(${auctions})
           and record.supplier_party_id is not null
           and record.method in ('learned', 'segment-pick', 'market-pick')
      ) shown
     order by sort_id`;
}

function insertOf(input: Parameters<ValueSplitStore["append"]>[1]): SQL {
  const values = input.assignments.map((assignment) => sql`(
    ${input.workspaceId}::bigint, ${assignment.registeredBusinessId}::bigint, ${assignment.auctionAttemptId}::bigint,
    ${assignment.baseAmount.amount}::numeric, ${assignment.sequence}::integer, ${assignment.floorRate}::numeric, ${assignment.cell}::integer, ${assignment.amount.amount}::numeric,
    ${assignment.reason}, ${assignment.method}, ${assignment.methodVersion}, ${assignment.basisPeriod},
    ${assignment.basisObservedThrough?.toString() ?? null}::timestamptz, ${assignment.basisCount}::integer,
    ${assignment.basisSupplierPartyId}::bigint, ${input.ruleVersion}, ${input.assignedAt.toString()}::timestamptz
  )`);
  return sql`
    insert into app.value_split_assignment (
      workspace_id, registered_business_id, auction_attempt_id, base_amount, assignment_sequence, floor_rate, multiple_ten_thousandths, amount,
      reason, method, method_version, basis_period, basis_observed_through, basis_count, basis_supplier_party_id, rule_version, assigned_at
    )
    values ${sql.join(values, sql`, `)}`;
}

function assignmentOf(row: StateRow, assignmentId: string): StoredValueSplitAssignment {
  return {
    assignmentId: bigintValue(assignmentId),
    auctionAttemptId: bigintValue(row.auction_attempt_id),
    workspaceId: bigintValue(row.workspace_id),
    registeredBusinessId: bigintValue(row.registered_business_id),
    businessNumber: row.business_number,
    baseAmount: krw(canonicalDecimal(row.base_amount, 2)),
    sequence: row.assignment_sequence,
    floorRate: bidRate(canonicalDecimal(row.floor_rate, 3)),
    cell: row.multiple_ten_thousandths,
    amount: krw(canonicalDecimal(row.amount, 2)),
    reason: row.reason,
    method: row.method,
    methodVersion: row.method_version,
    basisPeriod: row.basis_period,
    basisObservedThrough: row.basis_observed_through === null ? null : Temporal.Instant.from(row.basis_observed_through),
    basisCount: row.basis_count,
    basisSupplierPartyId: row.basis_supplier_party_id === null ? null : bigintValue(row.basis_supplier_party_id),
  };
}
