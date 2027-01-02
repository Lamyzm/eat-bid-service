/**
 * @module 책임: 번호표가 읽는 저장된 상태(자리에 든 계정과 이용권, 사업자번호의 등록, 저장한 번호, 번호를 주기 전에 보인 값)와 번호를 저장하는 SQL을
 * 소유한다(ADR 0148 결정 3·7·10, ADR 0156 결정 2·10). 새 번호를 정할 재료의 SQL은 `ticket-fact-queries.ts`에 있다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { hasActivePass } from "../../../../../../platform/database/active-pass";
import { isCustomerOrAskingTrial, isCustomerWorkspace, isTrialWorkspace } from "../../../../../../platform/database/customer-workspace";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../../../platform/database/sql-values";
import { supplierPartyOf } from "../../../../../../platform/database/supplier-party-of-number";
import { latestRevisionCte } from "../../../../infrastructure/drizzle/learned-pick-queries";
import type { NewTicket, TicketStateQuery } from "../../application/ticket-store";
import { TICKET_RULE_VERSION } from "../../domain/plan-tickets";

// 시각을 UTC 글자로 좁혀 받는다. driver의 시간 표현을 다룰 수 있는 파일은 `drizzle-auction-reader.ts` 하나다(AGENTS 17).
export const UTC_INSTANT_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"';

export type SeatAccountRow = Readonly<{
  workspace_id: string;
  trial: boolean;
  area_codes: readonly string[];
  passes: readonly { readonly starts_at: string; readonly ends_at: string }[];
}>;

/**
 * 지금 이용권이 있고 자리에 든 고객 계정이다. 값 판정이 이용권 없이 통과시키는 점검 계정은 고객이 아니라서 뺀다(ADR 0151). 체험 계정은 그 계정이 물을
 * 때(`askedBy`)만 낸다. 고객이 물을 때 내면 고객의 번호가 체험 계정 때문에 달라진다(ADR 0159). 이용권 기간은 끝난 것까지 모두 낸다. 연장은 새 줄이라
 * 지금 이용권만 보면 오래된 고객이 새로 들어온 것으로 보인다.
 */
export function seatAccountsQuery(at: Temporal.Instant, askedBy: bigint | null = null): SQL {
  return sql`
    select seat.workspace_id::text as workspace_id,
           ${isTrialWorkspace(sql`seat.workspace_id`)} as trial,
           json_agg(distinct area.code) as area_codes,
           (select json_agg(json_build_object(
                     'starts_at', to_char(period.starts_at at time zone 'utc', ${UTC_INSTANT_FORMAT}),
                     'ends_at', to_char(period.ends_at at time zone 'utc', ${UTC_INSTANT_FORMAT})) order by period.starts_at)
              from app.account_pass period
             where period.workspace_id = seat.workspace_id and period.canceled_at is null) as passes
      from app.account_seat seat
      join core.code_value area on area.code_value_id = seat.region_code_value_id
     where seat.removed_at is null
       and ${isCustomerOrAskingTrial(sql`seat.workspace_id`, askedBy)}
       and ${hasActivePass(sql`seat.workspace_id`, at)}
     group by seat.workspace_id
     order by seat.workspace_id`;
}

export type NumberProfileRow = Readonly<{
  business_number: string;
  supplier_party_id: string | null;
  registrations: readonly {
    readonly registered_business_id: string;
    readonly workspace_id: string;
    readonly registered_at: string;
    readonly active: boolean;
  }[];
}>;

/**
 * 이 계정들이 지금 등록해 둔 번호마다 한 줄이다. 등록 기록은 물은 계정뿐 아니라 그 번호를 등록한 적이 있는 모든 계정의 것을 낸다. 뺀 등록(`revoked_at`)도
 * 읽는다. 다시 등록하면 새 줄이 생기므로 처음 등록한 시각은 뺀 줄에만 남아 있다. 고객이 아닌
 * 계정의 등록은 읽지 않는다. 체험 계정은 그 계정을 물었을 때만 읽는다.
 */
export function numberProfilesQuery(workspaceIds: readonly bigint[]): SQL {
  return sql`
    with known as materialized (
      select distinct registration.business_number
        from app.registered_business registration
       where registration.revoked_at is null and registration.workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[])
    )
    select known.business_number,
           (select case when party.supplier_party_count = 1 then party.supplier_party_id end
              from ${supplierPartyOf(sql`known.business_number`)} party)::text as supplier_party_id,
           (select coalesce(json_agg(json_build_object(
                     'registered_business_id', registration.registered_business_id::text,
                     'workspace_id', registration.workspace_id::text,
                     'registered_at', to_char(registration.registered_at at time zone 'utc', ${UTC_INSTANT_FORMAT}),
                     'active', registration.revoked_at is null) order by registration.registered_at, registration.registered_business_id), '[]'::json)
              from app.registered_business registration
             where registration.business_number = known.business_number
               and (${isCustomerWorkspace(sql`registration.workspace_id`)}
                 or registration.workspace_id = any(${bigintArrayLiteral(workspaceIds)}::bigint[]))) as registrations
      from known
     order by known.business_number`;
}

export type StoredTicketRow = Readonly<{
  ticket_id: string;
  auction_attempt_id: string;
  workspace_id: string;
  business_number: string;
  registered_business_id: string;
  base_amount: string;
  assignment_sequence: number;
  ordering_bid_count: number;
  floor_rate: string;
  multiple_ten_thousandths: number;
  amount: string;
  reason: NewTicket["reason"];
  method: NewTicket["method"];
  method_version: string;
  basis_period: string | null;
  basis_observed_through: string | null;
  basis_count: number | null;
  basis_supplier_party_id: string | null;
}>;

/**
 * 이 공고들에서 저장한 번호다. `businessNumbers`를 주면 그 번호들의 것만 읽는다. 사업자번호가 없는 줄은 옛 규칙(`split-1`)의 배정이라 읽지 않는다.
 */
export function storedTicketsQuery(query: { readonly auctionAttemptIds: readonly bigint[]; readonly businessNumbers?: readonly string[] }): SQL {
  const ofNumbers = query.businessNumbers === undefined
    ? sql``
    : sql`and assignment.business_number = any(${textArrayLiteral(query.businessNumbers)}::char(10)[])`;
  return sql`
    select assignment.value_split_assignment_id::text as ticket_id,
           assignment.auction_attempt_id::text as auction_attempt_id,
           assignment.workspace_id::text as workspace_id,
           assignment.business_number,
           assignment.registered_business_id::text as registered_business_id,
           assignment.base_amount::text as base_amount,
           assignment.assignment_sequence,
           coalesce(assignment.ordering_bid_count, 0) as ordering_bid_count,
           assignment.floor_rate::text as floor_rate,
           assignment.multiple_ten_thousandths,
           assignment.amount::text as amount,
           assignment.reason, assignment.method, assignment.method_version, assignment.basis_period,
           to_char(assignment.basis_observed_through at time zone 'utc', ${UTC_INSTANT_FORMAT}) as basis_observed_through,
           assignment.basis_count,
           assignment.basis_supplier_party_id::text as basis_supplier_party_id
      from app.value_split_assignment assignment
     where assignment.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
       and assignment.business_number is not null
       ${ofNumbers}
     order by assignment.value_split_assignment_id`;
}

export type FirstTicketRow = Readonly<{ assigned_at: string }>;

/** 번호 줄 가운데 PK가 가장 작은 하나다. PK 순서로 찾으므로 표가 커져도 한 줄만 읽는다. 앞에 옛 규칙의 줄이 있으면 그만큼 지나친다. */
export function firstTicketQuery(): SQL {
  return sql`
    select to_char(assignment.assigned_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as assigned_at
      from app.value_split_assignment assignment
     where assignment.business_number is not null
     order by assignment.value_split_assignment_id
     limit 1`;
}

export type ShownValueRow = Readonly<{
  auction_attempt_id: string;
  supplier_party_id: string;
  method: "learned" | "segment-pick" | "market-pick";
  method_version: string;
  floor_rate: string;
  first_rate: string;
  second_rate: string | null;
  single_rate: string | null;
  basis_period: string | null;
  basis_observed_through: string | null;
  basis_count: number | null;
}>;

/**
 * 이 공고들에서 고객 화면이 보인 업체 값 전부이고, 나중에 보인 것이 앞이다. 이용권이 끝났거나 자리에 들지 않은 고객이 본 값도 든다. 그 금액으로 이미 넣었을 수
 * 있어 새 번호가 비켜 가야 한다(ADR 0156 결정 6). 계정 줄(전국 규칙·아침 갱신)은 업체의 값이 아니라 세지 않고, 고객이 아닌 계정이 본 값도
 * 세지 않는다.
 *
 * 값은 이용권이 있을 때만 보이므로 이용권을 가진 적이 있는 계정이 고객 전부다. 계정을 함께 거는 까닭은 장부 색인의 앞 열이 계정이라 공고만으로는 장부를
 * 통째로 훑기 때문이다.
 */
export function shownValuesQuery(query: TicketStateQuery): SQL {
  return sql`
    select record.auction_attempt_id::text as auction_attempt_id,
           record.supplier_party_id::text as supplier_party_id,
           record.method, record.method_version,
           record.floor_rate::text as floor_rate,
           record.first_base_relative_rate::text as first_rate,
           record.second_base_relative_rate::text as second_rate,
           record.single_base_relative_rate::text as single_rate,
           record.basis_period,
           to_char(record.basis_observed_through at time zone 'utc', ${UTC_INSTANT_FORMAT}) as basis_observed_through,
           record.basis_count
      from app.bid_display_record record
     where record.workspace_id = any(array(
             select distinct period.workspace_id from app.account_pass period where ${isCustomerWorkspace(sql`period.workspace_id`)}))
       and record.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
       and record.supplier_party_id is not null
       and record.method in ('learned', 'segment-pick', 'market-pick')
     order by record.last_served_at desc, record.bid_display_record_id desc`;
}

export type SeenLineRow = Readonly<{ auction_attempt_id: string; supplier_party_id: string | null; method: string; method_version: string; rate: string }>;

/**
 * 계정 하나의 화면이 이 공고들에서 마감 전에 보인 줄 가운데 번호의 값일 수 있는 것이다. 공고의 전국 규칙 줄은 마감 뒤에 상세를 열어도 남으므로 마감 시각을 함께 본다.
 * 마감 시각을 모르는 공고는 언제까지가 마감 전인지 몰라 아무 줄도 내지 않는다.
 */
export function seenLinesQuery(query: { readonly workspaceId: bigint; readonly auctionAttemptIds: readonly bigint[] }): SQL {
  return sql`
    with ${latestRevisionCte(query.auctionAttemptIds)}
    select record.auction_attempt_id::text as auction_attempt_id,
           record.supplier_party_id::text as supplier_party_id,
           record.method,
           record.method_version,
           record.first_base_relative_rate::text as rate
      from app.bid_display_record record
      join latest_revision latest on latest.auction_attempt_id = record.auction_attempt_id and record.first_served_at < latest.deadline_at
     where record.workspace_id = ${query.workspaceId}::bigint
       and record.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
       and record.method in ('learned', 'national-rule')`;
}

/** 조회 하나의 줄 전부를 JSON 배열 한 칸으로 만든다. 꼴이 다른 두 조회를 한 문장에 담아 같은 시점에서 읽고, 요청의 SQL 수를 줄인다(ADR 0125). */
export function rowsAsJson(query: SQL): SQL {
  return sql`(select coalesce(json_agg(entry), '[]'::json) from (${query}) entry)`;
}

export type TicketStateRow = Readonly<{ shown: readonly ShownValueRow[]; tickets: readonly StoredTicketRow[] }>;

export function ticketStateQuery(query: TicketStateQuery): SQL {
  return sql`
    select ${rowsAsJson(shownValuesQuery(query))} as shown,
           ${rowsAsJson(storedTicketsQuery({ auctionAttemptIds: query.auctionAttemptIds }))} as tickets`;
}

/** 공고 열쇠를 공고 번호 순으로 얻는다. 모든 요청이 같은 순서로 얻어야 서로 기다리다 멈추지 않는다. */
export function ticketLockQuery(auctionAttemptIds: readonly bigint[]): SQL {
  const keys = [...new Set(auctionAttemptIds)].sort((left, right) => (left < right ? -1 : 1)).map((id) => `value_split:auction:${id}`);
  return sql`
    select pg_advisory_xact_lock(hashtextextended(lock_key.value, 0))
      from (
        select entry.value
          from unnest(${textArrayLiteral(keys)}::text[]) with ordinality as entry(value, position)
         order by entry.position
        offset 0
      ) lock_key`;
}

export function ticketInsert(input: { readonly assignedAt: Temporal.Instant; readonly tickets: readonly NewTicket[] }): SQL {
  const values = input.tickets.map((ticket) => sql`(
    ${ticket.workspaceId}::bigint, ${ticket.registeredBusinessId}::bigint, ${ticket.businessNumber}::char(10), ${ticket.auctionAttemptId}::bigint,
    ${ticket.baseAmount.amount}::numeric, ${ticket.sequence}::integer, ${ticket.orderingBidCount}::integer, ${ticket.floorRate}::numeric,
    ${ticket.cell}::integer, ${ticket.amount.amount}::numeric, ${ticket.reason}, ${ticket.method}, ${ticket.methodVersion}, ${ticket.basisPeriod},
    ${ticket.basisObservedThrough?.toString() ?? null}::timestamptz, ${ticket.basisCount}::integer, ${ticket.basisSupplierPartyId}::bigint,
    ${TICKET_RULE_VERSION}, ${input.assignedAt.toString()}::timestamptz
  )`);
  return sql`
    insert into app.value_split_assignment (
      workspace_id, registered_business_id, business_number, auction_attempt_id, base_amount, assignment_sequence, ordering_bid_count, floor_rate,
      multiple_ten_thousandths, amount, reason, method, method_version, basis_period, basis_observed_through, basis_count, basis_supplier_party_id,
      rule_version, assigned_at
    )
    values ${sql.join(values, sql`, `)}`;
}
