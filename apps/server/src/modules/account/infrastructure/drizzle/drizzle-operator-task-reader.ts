/**
 * @module 책임: 운영 할 일 port의 계정·운영 기록 쪽(새 고객·다시 연락·고객과 업체 설명)을 PostgreSQL에서 읽는다(ADR 0094 결정 1, admin-ia spec §3, #701, #712).
 *
 * 새 고객은 칩과 같은 `newCustomerCondition`, 고객 이름 재료와 사업장↔업체 대조는 고객 목록과 같은 `businessCte`를 쓴다. 같은 질문에 두 번째
 * SQL을 두면 할 일 묶음 수와 칩 수, 할 일 줄 이름과 목록 줄 이름이 갈린다.
 */
import { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { isCustomerWorkspace } from "../../../../platform/database/customer-workspace";
import { bigintArrayLiteral } from "../../../../platform/database/sql-values";
import { customerName } from "../../application/browse-operator-customers";
import type { OperatorCustomerNameRecord } from "../../application/operator-customer-reader";
import type {
  FollowUpTaskRow,
  NewCustomerTaskRow,
  OperatorLastContactRecord,
  OperatorTaskCustomerRecord,
  OperatorTaskFirmRecord,
  OperatorTaskPage,
  OperatorTaskReader,
  OperatorTaskSlice,
} from "../../application/operator-task-reader";
import { UTC_INSTANT_FORMAT, count, identifier, instantOf, rows, type AccountDatabase, type Count } from "./account-sql";
import { newCustomerCondition } from "./new-customer-sql";
import { latestFirmContactSql } from "../../shared/firm-contacts/infrastructure/drizzle/latest-firm-contact-sql";
import { businessCte, businessNumberCandidates } from "../../shared/registered-businesses/infrastructure/drizzle/customer-business-queries";

type Id = string | bigint;

function lastContactOf(writtenAt: string | null, channel: string | null): OperatorLastContactRecord | null {
  if (writtenAt === null || channel === null) return null;
  if (channel !== "phone" && channel !== "message") throw new TypeError("Last contact channel is invalid");
  return { writtenAt: instantOf(writtenAt), channel };
}

/** 고객의 마지막 연락이다. 숨긴 기록과 메모는 세지 않는다(spec §3). */
const customerLastContactJoin = (workspaceId: SQL) => sql`left join lateral (
    select to_char(note.written_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as written_at, note.channel
      from app.operator_note note
     where note.workspace_id = ${workspaceId}
       and note.retracted_at is null
       and note.channel <> 'memo'
     order by note.operator_note_id desc
     limit 1
  ) last_contact on true`;

/** 업체의 마지막 연락이다. 메모를 적지 않은 통화는 기록 표에 없어 통화 표와 함께 읽는다(ADR 0158). */
const firmLastContactJoin = (supplierPartyId: SQL) => sql`left join lateral (
    select to_char(contact.contacted_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as written_at, contact.channel
      from (${latestFirmContactSql(supplierPartyId)}) contact
  ) last_contact on true`;

export class DrizzleOperatorTaskReader implements OperatorTaskReader {
  constructor(private readonly database: AccountDatabase) {}

  async newCustomers(page: OperatorTaskPage): Promise<OperatorTaskSlice<NewCustomerTaskRow>> {
    const [total] = rows<{ total: Count }>(await this.database.execute(sql`
      select count(*) as total from app.workspace workspace where ${newCustomerCondition(sql`workspace`)}
    `));
    const found = rows<{ workspace_id: Id; registered_at: string; same_number_customer_count: Count }>(await this.database.execute(sql`
      select workspace.workspace_id,
             to_char(first_registration.registered_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as registered_at,
             (
               select count(distinct other.workspace_id)
                 from app.registered_business mine
                 join app.registered_business other
                   on other.business_number = mine.business_number
                  and other.revoked_at is null
                  and other.workspace_id <> mine.workspace_id
                  and ${isCustomerWorkspace(sql`other.workspace_id`)}
                where mine.workspace_id = workspace.workspace_id and mine.revoked_at is null
             ) as same_number_customer_count
        from app.workspace workspace
        -- 뺀 사업장도 등록 이력이다(새 고객 판정과 같은 기준). 처음 등록한 시각이 기다린 시각이다.
        join lateral (
          select min(ever.registered_at) as registered_at
            from app.registered_business ever
           where ever.workspace_id = workspace.workspace_id
        ) first_registration on true
       where ${newCustomerCondition(sql`workspace`)}
       order by first_registration.registered_at, workspace.workspace_id
      offset ${page.offset}
       limit ${page.limit}
    `));
    return {
      count: count(total?.total),
      rows: found.map((row) => ({
        workspaceId: identifier(row.workspace_id),
        registeredAt: instantOf(row.registered_at),
        sameNumberCustomerCount: count(row.same_number_customer_count),
      })),
    };
  }

  async newCustomerIds(): Promise<readonly bigint[]> {
    return rows<{ workspace_id: Id }>(await this.database.execute(sql`
      select workspace.workspace_id from app.workspace workspace where ${newCustomerCondition(sql`workspace`)}
    `)).map((row) => identifier(row.workspace_id));
  }

  async followUps(today: Temporal.PlainDate, page: OperatorTaskPage): Promise<OperatorTaskSlice<FollowUpTaskRow>> {
    // 대상마다 지금 값은 가장 큰 변경 줄이다(ADR 0094 결정 3). 고객과 업체는 대상 열이 달라 섞이지 않는다.
    const due = sql`
      with current_change as (
        select distinct on (change.workspace_id, change.supplier_party_id)
               change.workspace_id, change.supplier_party_id, change.next_contact_on
          from app.operator_follow_up_change change
         order by change.workspace_id, change.supplier_party_id, change.operator_follow_up_change_id desc
      ),
      due as (
        select * from current_change
         where next_contact_on is not null and next_contact_on <= ${today.toString()}::date
      )`;
    // `영업 안 함`인 업체를 따로 거르지 않는다. 켜는 거래가 같은 잠금 아래 날을 비우고, 켜진 동안 연락 기록은 새 날을 받지 않는다(#712).
    // 그래서 켜진 업체에는 잡힌 날이 남지 않는다.
    const [total] = rows<{ total: Count }>(await this.database.execute(sql`${due} select count(*) as total from due`));
    const found = rows<{ workspace_id: Id | null; supplier_party_id: Id | null; next_contact_on: string }>(await this.database.execute(sql`
      ${due}
      select workspace_id, supplier_party_id, next_contact_on::text as next_contact_on
        from due
       order by next_contact_on, workspace_id nulls last, supplier_party_id nulls last
      offset ${page.offset}
       limit ${page.limit}
    `));
    return {
      count: count(total?.total),
      rows: found.map((row): FollowUpTaskRow => ({
        target: row.workspace_id !== null
          ? { kind: "customer", workspaceId: identifier(row.workspace_id) }
          : { kind: "firm", supplierPartyId: identifier(row.supplier_party_id ?? 0n) },
        nextContactOn: Temporal.PlainDate.from(row.next_contact_on),
      })),
    };
  }

  async describeCustomers(workspaceIds: readonly bigint[]): Promise<ReadonlyMap<bigint, OperatorTaskCustomerRecord>> {
    if (workspaceIds.length === 0) return new Map();
    const found = rows<{
      workspace_id: Id;
      operator_name: string | null;
      representative_label: string | null;
      business_count: Count;
      written_at: string | null;
      channel: string | null;
    }>(await this.database.execute(sql`
      with ${businessCte},
      target as (select unnest(${bigintArrayLiteral(workspaceIds)}::bigint[]) as workspace_id),
      summary as (
        select workspace_id, count(*) as business_count, max(supplier_label) filter (where position = 1) as representative_label
          from labeled
         where workspace_id in (select workspace_id from target)
         group by workspace_id
      )
      select workspace.workspace_id, workspace.operator_name, summary.representative_label,
             coalesce(summary.business_count, 0) as business_count, last_contact.written_at, last_contact.channel
        from target
        join app.workspace workspace on workspace.workspace_id = target.workspace_id
        left join summary on summary.workspace_id = target.workspace_id
        ${customerLastContactJoin(sql`target.workspace_id`)}
    `));
    return new Map(found.map((row) => [identifier(row.workspace_id), {
      name: customerName({
        operatorName: row.operator_name,
        representativeLabel: row.representative_label,
        businessCount: count(row.business_count),
      }),
      lastContact: lastContactOf(row.written_at, row.channel),
    }]));
  }

  async describeFirms(
    supplierPartyIds: readonly bigint[],
    countedWorkspaceIds: readonly bigint[],
    ourCustomerLimit: number,
  ): Promise<ReadonlyMap<bigint, OperatorTaskFirmRecord>> {
    if (supplierPartyIds.length === 0) return new Map();
    const firms = rows<{ supplier_party_id: Id; supplier_label: string | null; written_at: string | null; channel: string | null }>(
      await this.database.execute(sql`
        with target as (select unnest(${bigintArrayLiteral(supplierPartyIds)}::bigint[]) as supplier_party_id)
        select target.supplier_party_id, label.supplier_label, last_contact.written_at, last_contact.channel
          from target
          left join lateral (
            select bid.supplier_label
              from core.bid_submission bid
             where bid.supplier_party_id = target.supplier_party_id and bid.supplier_label is not null and bid.supplier_label <> ''
             order by bid.opened_at desc
             limit 1
          ) label on true
          ${firmLastContactJoin(sql`target.supplier_party_id`)}
      `),
    );
    // 우리 고객: 세는 고객 가운데 이 업체 사업자번호를 빼지 않은 사업장으로 가진 계정이다(spec §3). 사업자번호로 대조한다 — 같은 번호의 eaT 업체가
    // 둘이어도 두 업체 모두의 우리 고객이다. 업체 하나로 좁히면 업체 화면 `함께 넣은 고객`이 그 업체 자신의 고객을 상대로 센다. 새 고객을 먼저 둔다.
    const ours = countedWorkspaceIds.length === 0 ? [] : rows<{ supplier_party_id: Id; workspace_id: Id; is_new: boolean }>(
      await this.database.execute(sql`
        select distinct supplier.supplier_party_id, registration.workspace_id, ${newCustomerCondition(sql`workspace`)} as is_new
          from core.supplier_party supplier
          join core.code_value value on value.code_value_id = supplier.business_number_code_value_id
          join app.registered_business registration
            on registration.revoked_at is null and value.code in ${businessNumberCandidates}
          join app.workspace workspace on workspace.workspace_id = registration.workspace_id
         where supplier.supplier_party_id = any(${bigintArrayLiteral(supplierPartyIds)}::bigint[])
           and registration.workspace_id = any(${bigintArrayLiteral(countedWorkspaceIds)}::bigint[])
         order by supplier.supplier_party_id, is_new desc, registration.workspace_id
      `),
    );
    const byFirm = new Map<bigint, bigint[]>();
    for (const row of ours) {
      const firm = identifier(row.supplier_party_id);
      byFirm.set(firm, [...(byFirm.get(firm) ?? []), identifier(row.workspace_id)]);
    }
    const shownIds = [...new Set([...byFirm.values()].flatMap((ids) => ids.slice(0, ourCustomerLimit)))];
    const names = await this.describeCustomers(shownIds);
    const nameOf = (workspaceId: bigint): OperatorCustomerNameRecord => names.get(workspaceId)?.name ?? { kind: "unnamed" };
    return new Map(firms.map((row) => {
      const supplierPartyId = identifier(row.supplier_party_id);
      const customers = byFirm.get(supplierPartyId) ?? [];
      return [supplierPartyId, {
        label: row.supplier_label,
        ourCustomers: customers.slice(0, ourCustomerLimit).map((workspaceId) => ({ workspaceId, name: nameOf(workspaceId) })),
        ourCustomerCount: customers.length,
        lastContact: lastContactOf(row.written_at, row.channel),
      }];
    }));
  }
}
