/**
 * @module 책임: 번호표가 읽는 저장된 상태(사업자번호의 등록·결정·이용권·지역, 저장한 번호, 켜기 전에 보인 값)와 번호를 저장하는 SQL을 소유한다
 * (ADR 0148 결정 3·4·7·10). 새 번호를 정할 재료의 SQL은 `ticket-fact-queries.ts`에 있다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { notProbeWorkspace } from "../../../../../../platform/database/not-probe-workspace";
import { bigintArrayLiteral, textArrayLiteral } from "../../../../../../platform/database/sql-values";
import { supplierPartyOf } from "../../../../../../platform/database/supplier-party-of-number";
import { eligibilityAreaCodeCte } from "../../../../infrastructure/drizzle/eligibility-area-sql";
import type { NewTicket, TicketQuery, TicketStateQuery } from "../../application/ticket-store";
import { TICKET_RULE_VERSION } from "../../domain/plan-tickets";
import { currentNumberLinkQuery, registrationFactColumns, UTC_INSTANT_FORMAT, type NumberFactRow } from "./drizzle-number-group-reader";

export type NumberProfileRow = NumberFactRow & Readonly<{
  passes: readonly { readonly starts_at: string; readonly ends_at: string }[] | null;
  supplier_party_id: string | null;
  operator_area_ids: readonly string[] | null;
}>;

/**
 * 물은 번호를 등록했거나 운영자가 정해 둔 계정들의 번호 전부를, (번호, 등록 줄)마다 한 줄로 읽는다. 묶음의 다른 사업장은 로그인한 계정이 등록하지 않은
 * 번호일 수 있어 계정의 사업장 목록으로는 찾지 못한다. 운영자가 다른 계정의 번호를 옮겨 넣은 묶음이 그렇다. 점검 계정의 등록은 묶음 조회와 같이 읽지 않는다.
 */
export function numberProfilesQuery(query: { readonly businessNumbers: readonly string[]; readonly at: Temporal.Instant }): SQL {
  const asked = sql`${textArrayLiteral([...new Set(query.businessNumbers)])}::char(10)[]`;
  return sql`
    with ${eligibilityAreaCodeCte()},
    account as materialized (
      select registration.workspace_id from app.registered_business registration
       where registration.business_number = any(${asked}) and ${notProbeWorkspace(sql`registration.workspace_id`)}
      union
      select link.workspace_id from app.business_number_link link where link.business_number = any(${asked}) and link.cancelled_at is null
    ), known as materialized (
      select entry.business_number from unnest(${asked}) as entry(business_number)
      union
      select registration.business_number from app.registered_business registration
       where registration.revoked_at is null and registration.workspace_id in (select account.workspace_id from account)
      union
      select link.business_number from app.business_number_link link
       where link.cancelled_at is null and link.workspace_id in (select account.workspace_id from account)
    ), number as materialized (
      select known.business_number, decision.workspace_id as decided_workspace_id,
             case when party.supplier_party_count = 1 then party.supplier_party_id end as supplier_party_id
        from known
        left join lateral (${currentNumberLinkQuery(sql`known.business_number`)}) decision on true
        left join lateral ${supplierPartyOf(sql`known.business_number`)} party on true
    )
    select number.business_number,
           number.decided_workspace_id::text as decided_workspace_id,
           number.supplier_party_id::text as supplier_party_id,
           ${registrationFactColumns(query.at)},
           (select json_agg(json_build_object(
                     'starts_at', to_char(period.starts_at at time zone 'utc', ${UTC_INSTANT_FORMAT}),
                     'ends_at', to_char(period.ends_at at time zone 'utc', ${UTC_INSTANT_FORMAT})) order by period.starts_at)
              from app.account_pass period
             where period.workspace_id = registration.workspace_id and period.canceled_at is null) as passes,
           (select json_agg(chosen.eligibility_area_code_value_id::text order by chosen.eligibility_area_code_value_id)
              from app.registered_business_eligibility_area chosen
              join eligibility_area_code code on code.code_value_id = chosen.eligibility_area_code_value_id
             where chosen.registered_business_id = registration.registered_business_id) as operator_area_ids
      from number
      left join app.registered_business registration
        on registration.business_number = number.business_number and ${notProbeWorkspace(sql`registration.workspace_id`)}
     order by number.business_number, registration.registered_at, registration.registered_business_id`;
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

/** 이 묶음들의 번호와, 이 번호들이 다른 묶음에서 받은 번호다. 사업자번호가 없는 줄은 옛 규칙(`split-1`)의 배정이라 읽지 않는다. */
export function storedTicketsQuery(query: TicketQuery): SQL {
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
       and (assignment.workspace_id = any(${bigintArrayLiteral(query.groupWorkspaceIds)}::bigint[])
            or assignment.business_number = any(${textArrayLiteral(query.businessNumbers)}::char(10)[]))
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
 * (공고, 업체)마다 화면이 마지막으로 보인 업체 값이다. 계정 줄(전국 규칙·아침 갱신)은 업체의 값이 아니라 세지 않는다. 계정을 함께 거는 까닭은 장부 색인의 앞
 * 열이 계정이라 공고만으로는 장부를 통째로 훑기 때문이다.
 */
export function shownValuesQuery(query: TicketStateQuery): SQL {
  return sql`
    select distinct on (record.auction_attempt_id, record.supplier_party_id)
           record.auction_attempt_id::text as auction_attempt_id,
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
     where record.workspace_id = any(${bigintArrayLiteral(query.ledgerWorkspaceIds)}::bigint[])
       and record.auction_attempt_id = any(${bigintArrayLiteral(query.auctionAttemptIds)}::bigint[])
       and record.supplier_party_id = any(${bigintArrayLiteral(query.supplierPartyIds)}::bigint[])
       and record.method in ('learned', 'segment-pick', 'market-pick')
     order by record.auction_attempt_id, record.supplier_party_id, record.last_served_at desc, record.bid_display_record_id desc`;
}

/** 묶음 열쇠를 번호 순으로, 그다음 사업자번호 열쇠를 글자 순으로 얻는다. 모든 요청이 같은 순서로 얻어야 서로 기다리다 멈추지 않는다. */
export function ticketLockQuery(query: Pick<TicketStateQuery, "groupWorkspaceIds" | "businessNumbers">): SQL {
  const workspaceIds = [...new Set(query.groupWorkspaceIds)].sort((left, right) => (left < right ? -1 : 1));
  const keys = [
    ...workspaceIds.map((workspaceId) => `value_split:workspace:${workspaceId}`),
    ...[...new Set(query.businessNumbers)].sort().map((number) => `value_split:number:${number}`),
  ];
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
