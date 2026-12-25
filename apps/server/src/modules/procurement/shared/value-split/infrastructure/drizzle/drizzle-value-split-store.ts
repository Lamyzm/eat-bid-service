/**
 * @module 책임: 값 나누기 배정 port를 `app.value_split_assignment`의 조회·잠금·INSERT로 구현한다(ADR 0142·0147). 고치거나 지우는 문장은 두지 않는다.
 */
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { latestRevisionOrder } from "../../../../../../platform/database/latest-revision-order";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../../platform/database/unit-of-work";
import type { AuctionReadDatabase } from "../../../../infrastructure/drizzle/drizzle-auction-reader";
import { ELIGIBILITY_AREA_ROLE } from "../../../../infrastructure/drizzle/eligibility-area-sql";
import { itemAtomCte } from "../../../../infrastructure/drizzle/open-auction-queries";
import { bigintValue } from "../../../../infrastructure/drizzle/postgres-row-values";
import { WIN_RATIO_DIGITS } from "../../domain/split-gain";
import type {
  NoticeSplitStore,
  RecentBidderQuery,
  StoredValueSplitAssignment,
  ValueSplitQuery,
  ValueSplitState,
  ValueSplitStore,
} from "../../application/value-split-store";

type StateRow = Readonly<{
  /** 배정 줄이 아니라 "이미 본 공고" 표지면 null이다. */
  assignment_id: string | null;
  split_scope: StoredValueSplitAssignment["scope"];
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
  expected_win_ratio: string | null;
  first_multiple_ten_thousandths: number | null;
  first_expected_win_ratio: string | null;
  expected_round_count: number | null;
}>;

// 시각을 UTC 글자로 좁혀 받는다. driver의 시간 표현을 다룰 수 있는 파일은 `drizzle-auction-reader.ts` 하나다(AGENTS 17).
const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

/** 한 문장에 넣을 배정 줄 수다. 줄마다 값이 22개라 PostgreSQL의 문장당 파라미터 한도(65,535개)를 넘지 않게 나눈다. */
const ROWS_PER_INSERT = 2000;

export class DrizzleValueSplitStore implements ValueSplitStore, NoticeSplitStore {
  async read(transaction: TransactionHandle, query: ValueSplitQuery): Promise<ValueSplitState> {
    const result = await execute(transaction, valueSplitStateQuery(query));
    const rows = Array.isArray(result) ? result as StateRow[] : [];
    const assignments = rows.flatMap((row) => row.assignment_id === null ? [] : [assignmentOf(row, row.assignment_id)]);
    return {
      assignments: assignments.filter((assignment) => assignment.workspaceId === query.workspaceId),
      elsewhere: assignments.filter((assignment) => assignment.workspaceId !== query.workspaceId),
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

  async readNotice(transaction: TransactionHandle, auctionAttemptId: bigint): Promise<readonly StoredValueSplitAssignment[]> {
    const result = await execute(transaction, noticeAssignmentsQuery(auctionAttemptId));
    return (Array.isArray(result) ? result as StateRow[] : []).flatMap((row) => row.assignment_id === null ? [] : [assignmentOf(row, row.assignment_id)]);
  }

  async lockNotice(transaction: TransactionHandle, auctionAttemptId: bigint): Promise<void> {
    // 한 transaction이 공고 하나만 잠그므로 열쇠를 얻는 순서를 정하지 않아도 서로 기다리다 멈추지 않는다.
    await execute(transaction, sql`select pg_advisory_xact_lock(hashtextextended(${`value_split:notice:${auctionAttemptId}`}, 0))`);
  }

  async recentBidders(transaction: TransactionHandle, query: RecentBidderQuery): Promise<ReadonlyMap<bigint, ReadonlySet<bigint>>> {
    const result = await execute(transaction, recentBiddersQuery(query));
    const bidders = new Map<bigint, Set<bigint>>();
    for (const row of Array.isArray(result) ? result as RecentBidderRow[] : []) {
      const auction = bigintValue(row.auction_attempt_id);
      bidders.set(auction, (bidders.get(auction) ?? new Set()).add(bigintValue(row.supplier_party_id)));
    }
    return bidders;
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

/** 배정 줄 하나를 읽는 열이다. 계정으로 읽든 공고로 읽든 같은 꼴이어야 같은 변환(`assignmentOf`)을 쓴다. */
const ASSIGNMENT_COLUMNS = sql`assignment.value_split_assignment_id::text as assignment_id,
           assignment.split_scope,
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
           assignment.expected_win_ratio::text as expected_win_ratio, assignment.first_multiple_ten_thousandths,
           assignment.first_expected_win_ratio::text as first_expected_win_ratio, assignment.expected_round_count,
           assignment.value_split_assignment_id as sort_id`;

/** 공고 하나에서 모든 계정이 받은 배정이다. 공고 전체로 나눌 때 이미 나간 값을 피하는 데만 쓴다(ADR 0147). */
export function noticeAssignmentsQuery(auctionAttemptId: bigint): SQL {
  return sql`
    select ${ASSIGNMENT_COLUMNS}
      from app.value_split_assignment assignment
      join app.registered_business registration on registration.registered_business_id = assignment.registered_business_id
     where assignment.auction_attempt_id = ${auctionAttemptId}::bigint
     order by sort_id`;
}

/** 이 계정의 배정 줄, 물은 사업자번호가 다른 계정에서 받은 자기 배정 줄, "이 계정이 업체 값을 이미 본 공고" 표지를 한 문장으로 읽는다. 업체 값이 아닌 계정 줄(전국 규칙·아침 갱신)은 표지로 세지 않는다. */
export function valueSplitStateQuery(query: ValueSplitQuery): SQL {
  const auctions = sql`${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[]`;
  return sql`
    select ${ASSIGNMENT_COLUMNS}
      from app.value_split_assignment assignment
      join app.registered_business registration on registration.registered_business_id = assignment.registered_business_id
     where assignment.auction_attempt_id = any(${auctions})
       and (assignment.workspace_id = ${query.workspaceId}::bigint
            or registration.business_number = any(${textArrayLiteral(query.businessNumbers)}::text[]))
    union all
    select null, null, shown.auction_attempt_id::text, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null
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

type RecentBidderRow = Readonly<{ auction_attempt_id: string; supplier_party_id: string }>;

/** 개정본 하나의 지역과 품목이다. 배열 하위 조회라 개정본마다 PK 앞 열로 찾는다. 조인으로 붙이면 계획기가 코드 연결 표를 통째로 훑고 정렬한다. */
function codesOf(revision: SQL): SQL {
  return sql`
             array(select area.code_value_id from core.auction_revision_code_value area
                    where area.auction_revision_id = ${revision} and area.role = ${ELIGIBILITY_AREA_ROLE}) as area_ids,
             array(select item.code_value_id from core.auction_revision_code_value item
                    where item.auction_revision_id = ${revision} and item.role = 'item'
                      and item.code_value_id in (select item_atom.code_value_id from item_atom)) as item_ids`;
}

/**
 * 공고마다 창 안에서 같은 지역·품목에 넣은 업체다. 공고의 지역·품목은 최신 개정본, 지난 투찰은 그 투찰이 달린 개정본에서 읽는다. 지난 투찰을 먼저
 * (업체, 지역, 품목) 짝으로 줄인 뒤 공고와 맞댄다 — 투찰을 그대로 맞대면 업체 투찰 수와 공고 수가 곱해진다. 품목이 비면 지역만 맞춘다.
 */
export function recentBiddersQuery(query: RecentBidderQuery): SQL {
  return sql`
    with ${itemAtomCte()},
    target as materialized (
      select distinct on (revision.auction_attempt_id) revision.auction_attempt_id, revision.auction_revision_id
        from core.auction_revision revision
       where revision.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
       order by revision.auction_attempt_id, ${latestRevisionOrder("revision")}
    ), target_code as materialized (
      select target.auction_attempt_id, ${codesOf(sql`target.auction_revision_id`)}
        from target
    ), past as materialized (
      select distinct bid.supplier_party_id, bid.auction_revision_id
        from core.bid_submission bid
       where bid.supplier_party_id = any(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[])
         and bid.opened_at >= ${query.openedFrom.toString()}::timestamptz
         and bid.opened_at < ${query.openedBefore.toString()}::timestamptz
    ), notice as materialized (
      select revision.auction_revision_id, ${codesOf(sql`revision.auction_revision_id`)}
        from (select distinct past.auction_revision_id from past) revision
    ), past_code as materialized (
      select distinct past.supplier_party_id, area.code_value_id as area_id, item.code_value_id as item_id
        from past
        join notice on notice.auction_revision_id = past.auction_revision_id
        cross join lateral unnest(notice.area_ids) as area(code_value_id)
        left join lateral unnest(notice.item_ids) as item(code_value_id) on true
    )
    select distinct target_code.auction_attempt_id::text as auction_attempt_id, past_code.supplier_party_id::text as supplier_party_id
      from target_code
      join past_code on past_code.area_id = any(target_code.area_ids)
     where cardinality(target_code.item_ids) = 0 or past_code.item_id is null or past_code.item_id = any(target_code.item_ids)`;
}

function insertOf(input: Parameters<ValueSplitStore["append"]>[1]): SQL {
  const values = input.assignments.map((assignment) => sql`(
    ${assignment.scope}, ${input.workspaceId}::bigint, ${assignment.registeredBusinessId}::bigint, ${assignment.auctionAttemptId}::bigint,
    ${assignment.baseAmount.amount}::numeric, ${assignment.sequence}::integer, ${assignment.floorRate}::numeric, ${assignment.cell}::integer, ${assignment.amount.amount}::numeric,
    ${assignment.reason}, ${assignment.method}, ${assignment.methodVersion}, ${assignment.basisPeriod},
    ${assignment.basisObservedThrough?.toString() ?? null}::timestamptz, ${assignment.basisCount}::integer,
    ${assignment.basisSupplierPartyId}::bigint, ${assignment.expectation.winRatio}::numeric, ${assignment.expectation.firstCell}::integer,
    ${assignment.expectation.firstWinRatio}::numeric, ${assignment.expectation.roundCount}::integer, ${input.ruleVersion}, ${input.assignedAt.toString()}::timestamptz
  )`);
  return sql`
    insert into app.value_split_assignment (
      split_scope, workspace_id, registered_business_id, auction_attempt_id, base_amount, assignment_sequence, floor_rate, multiple_ten_thousandths, amount,
      reason, method, method_version, basis_period, basis_observed_through, basis_count, basis_supplier_party_id,
      expected_win_ratio, first_multiple_ten_thousandths, first_expected_win_ratio, expected_round_count, rule_version, assigned_at
    )
    values ${sql.join(values, sql`, `)}`;
}

function assignmentOf(row: StateRow, assignmentId: string): StoredValueSplitAssignment {
  return {
    assignmentId: bigintValue(assignmentId),
    scope: row.split_scope,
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
    expectation: {
      winRatio: row.expected_win_ratio === null ? null : canonicalDecimal(row.expected_win_ratio, WIN_RATIO_DIGITS),
      firstCell: row.first_multiple_ten_thousandths,
      firstWinRatio: row.first_expected_win_ratio === null ? null : canonicalDecimal(row.first_expected_win_ratio, WIN_RATIO_DIGITS),
      roundCount: row.expected_round_count,
    },
  };
}
