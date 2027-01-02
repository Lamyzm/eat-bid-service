/**
 * @module 책임: 업체 운영 판 port를 `app.sales_decline_change`(추가 전용)·`app.operator_firm_phone`(현재값)과 core 업체 관측으로 읽고 쓴다
 * (ADR 0094 결정 2·3, #712).
 *
 * 왜 연락 기록과 같은 잠금 열쇠인가: `영업 안 함`을 켜는 거래는 다시 연락할 날을 비우고, 연락 기록 남기기는 켜진 업체에 새 날을 받지 않는다.
 * 두 거래가 서로 다른 잠금을 잡으면 켜는 사이 남긴 기록이 새 날을 잡아 켠 업체가 할 일에 다시 뜬다. 같은 열쇠로 줄을 세운다.
 */
import { Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import type {
  OperatorFirmDeclineChangeRecord,
  OperatorFirmDeclineInput,
  OperatorFirmPhoneInput,
  OperatorFirmSalesRow,
  OperatorFirmSalesStore,
  SeenFirmPhone,
} from "../../application/operator-firm-sales";
import { UTC_INSTANT_FORMAT, identifier, instantOf, rows, type AccountDatabase } from "./account-sql";
import { firmNoteLockKey } from "./drizzle-operator-note-store";

type HeadRow = Readonly<{
  supplier_label: string | null;
  business_number: string | null;
  region: string | null;
  phone_number: string | null;
  phone_updated_at: string | null;
  value_check_reason: string | null;
}>;

type ChangeRow = Readonly<{ declined: boolean; reason: string | null; changed_at: string; changed_by: string }>;

function changeOf(row: ChangeRow): OperatorFirmDeclineChangeRecord {
  const common = { changedAt: instantOf(row.changed_at), changedByPrincipalId: identifier(row.changed_by) };
  if (!row.declined) return { declined: false, ...common };
  if (row.reason === null) throw new TypeError("Declined sales change has no reason");
  return { declined: true, reason: row.reason, ...common };
}

const firmExists = (supplierPartyId: bigint) =>
  sql`exists (select 1 from core.supplier_party where supplier_party_id = ${supplierPartyId})`;

const lockFirm = (supplierPartyId: bigint) =>
  sql`select pg_advisory_xact_lock(hashtextextended(${firmNoteLockKey(supplierPartyId)}, 0))`;

/** 잠근 거래 안에서 읽는 지금 번호다. 업체가 없으면 `found`가 false다. */
async function currentPhone(transaction: Pick<AccountDatabase, "execute">, supplierPartyId: bigint) {
  const row = rows<{ found: boolean; phone_number: string | null; updated_at: string | null }>(await transaction.execute(sql`
    select ${firmExists(supplierPartyId)} as found,
           (select phone_number from app.operator_firm_phone where supplier_party_id = ${supplierPartyId}) as phone_number,
           (select to_char(updated_at at time zone 'utc', ${UTC_INSTANT_FORMAT})
              from app.operator_firm_phone where supplier_party_id = ${supplierPartyId}) as updated_at
  `))[0];
  const updatedAt = row?.updated_at ?? null;
  return {
    found: row?.found ?? false,
    phoneNumber: row?.phone_number ?? null,
    updatedAt: updatedAt === null ? null : instantOf(updatedAt),
  };
}

/** 누른 사람이 보던 번호가 지금 번호인가. 무엇을 보았는지 보내지 않은 요청은 예전처럼 그대로 쓴다. */
function isSeen(updatedAt: Temporal.Instant | null, seen: SeenFirmPhone): boolean {
  if (seen === undefined) return true;
  if (seen === null || updatedAt === null) return seen === updatedAt;
  return Temporal.Instant.compare(seen, updatedAt) === 0;
}

/**
 * 업체를 `firmNoteLockKey`로 잠근 거래 안에서 지금 값과 다를 때만 한 줄을 남기고, 켜는 줄이면 다시 연락할 날을 비우고 연락할 목록에서 뺀다. 업체가 없으면
 * false다. 통화 결과(ADR 0158)도 같은 거래에서 부른다.
 */
export async function writeFirmDecline(
  transaction: Pick<AccountDatabase, "execute">,
  supplierPartyId: bigint,
  input: OperatorFirmDeclineInput,
  actorPrincipalId: bigint,
): Promise<boolean> {
  // 잠근 뒤의 다음 문장에서 지금 값을 읽는다(같은 문장이면 잠금을 기다리기 전 snapshot을 본다).
  const head = rows<{ found: boolean; declined: boolean | null; next_contact_on: string | null }>(await transaction.execute(sql`
    select ${firmExists(supplierPartyId)} as found,
           (select declined from app.sales_decline_change
             where supplier_party_id = ${supplierPartyId} order by sales_decline_change_id desc limit 1) as declined,
           (select next_contact_on::text from app.operator_follow_up_change
             where supplier_party_id = ${supplierPartyId} order by operator_follow_up_change_id desc limit 1) as next_contact_on
  `))[0];
  if (head === undefined || !head.found) return false;
  // 지금 값과 같으면 줄을 남기지 않는다. 켠 채 사유만 다시 보내는 것도 같다 — 사유를 고치려면 끄고 다시 켠다(이력이 그대로 남는다).
  if ((head.declined ?? false) === input.declined) return true;
  await transaction.execute(sql`
    insert into app.sales_decline_change (supplier_party_id, declined, reason, changed_by_principal_id, changed_at)
    values (${supplierPartyId}, ${input.declined}, ${input.declined ? input.reason.trim() : null}, ${actorPrincipalId}, now())
  `);
  if (!input.declined) return true;
  // 전화하지 않을 업체가 연락할 목록에 남으면 누군가 그대로 전화한다.
  await transaction.execute(sql`delete from app.operator_call_list_entry where supplier_party_id = ${supplierPartyId}`);
  await transaction.execute(sql`delete from app.operator_firm_hold where supplier_party_id = ${supplierPartyId}`);
  if (head.next_contact_on !== null) {
    await transaction.execute(sql`
      insert into app.operator_follow_up_change (supplier_party_id, next_contact_on, changed_by_principal_id, changed_at)
      values (${supplierPartyId}, null, ${actorPrincipalId}, now())
    `);
  }
  return true;
}

export class DrizzleOperatorFirmSalesStore implements OperatorFirmSalesStore {
  constructor(private readonly database: AccountDatabase) {}

  async read(supplierPartyId: bigint, declineLimit: number): Promise<OperatorFirmSalesRow | null> {
    const head = rows<HeadRow>(await this.database.execute(sql`
      select label.supplier_label,
             replace(number.code, '-', '') as business_number,
             area.label as region,
             phone.phone_number,
             to_char(phone.updated_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as phone_updated_at,
             target.reason as value_check_reason
        from core.supplier_party party
        left join core.code_value number
          on number.code_value_id = party.business_number_code_value_id
        -- 이름과 지역은 가장 최근 명단 한 줄에서 읽는다. 지역은 그 공고의 참가제한지역 코드의 최신 관측 이름이고(참가지역 목록과 같은 고르기),
        -- 지도 검색 링크의 시군구로만 쓴다. 제한지역이 여럿이면 코드 순 첫 줄이다.
        left join lateral (
          select bid.supplier_label, bid.auction_revision_id
            from core.bid_submission bid
           where bid.supplier_party_id = party.supplier_party_id and bid.supplier_label is not null and bid.supplier_label <> ''
           order by bid.opened_at desc
           limit 1
        ) label on true
        left join lateral (
          select (select observation.label
                    from core.code_label_observation observation
                   where observation.code_value_id = code.code_value_id
                   order by observation.observed_at desc, observation.code_label_observation_id desc
                   limit 1) as label
            from core.auction_revision_code_value link
            join core.code_value code on code.code_value_id = link.code_value_id
           where link.auction_revision_id = label.auction_revision_id and link.role = 'eligibility_area'
           order by code.code
           limit 1
        ) area on true
        left join app.operator_firm_phone phone on phone.supplier_party_id = party.supplier_party_id
        left join app.value_check_target target on target.supplier_party_id = party.supplier_party_id and target.removed_at is null
       where party.supplier_party_id = ${supplierPartyId}
    `))[0];
    if (head === undefined) return null;
    const changes = rows<ChangeRow>(await this.database.execute(sql`
      select change.declined, change.reason,
             to_char(change.changed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as changed_at,
             change.changed_by_principal_id::text as changed_by
        from app.sales_decline_change change
       where change.supplier_party_id = ${supplierPartyId}
       order by change.sales_decline_change_id desc
       limit ${declineLimit}
    `));
    return {
      supplierPartyId,
      label: head.supplier_label,
      businessNumber: head.business_number,
      region: head.region,
      declineChanges: changes.map(changeOf),
      phone: head.phone_number === null || head.phone_updated_at === null
        ? null
        : { phoneNumber: head.phone_number, updatedAt: instantOf(head.phone_updated_at) },
      valueCheckReason: head.value_check_reason,
    };
  }

  async setDecline(supplierPartyId: bigint, input: OperatorFirmDeclineInput, actorPrincipalId: bigint): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      await transaction.execute(lockFirm(supplierPartyId));
      return writeFirmDecline(transaction, supplierPartyId, input, actorPrincipalId);
    });
  }

  /** 견주기와 쓰기를 한 잠금 아래 둔다. 따로 두면 두 사람이 같은 번호를 보고 동시에 저장할 때 뒤의 것이 앞의 것을 덮는다. */
  async setPhone(
    supplierPartyId: bigint,
    input: OperatorFirmPhoneInput,
    actorPrincipalId: bigint,
    seen?: SeenFirmPhone,
  ): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      await transaction.execute(lockFirm(supplierPartyId));
      const now = await currentPhone(transaction, supplierPartyId);
      if (!now.found) return false;
      if (!isSeen(now.updatedAt, seen) && now.phoneNumber !== input.phoneNumber) return true;
      await transaction.execute(sql`
        insert into app.operator_firm_phone (supplier_party_id, phone_number, source, source_text, confirmed_on, updated_at, updated_by_principal_id)
        values (${supplierPartyId}, ${input.phoneNumber}, ${input.source?.kind ?? null}::varchar,
                ${input.source?.kind === "other" ? input.source.text : null}::text, (now() at time zone 'Asia/Seoul')::date, now(), ${actorPrincipalId})
        on conflict (supplier_party_id) do update
          set phone_number = excluded.phone_number,
              source = excluded.source,
              source_text = excluded.source_text,
              confirmed_on = excluded.confirmed_on,
              -- 같은 번호를 다시 확인했거나 찾은 곳만 고쳤으면 번호를 적은 시각은 그대로다. 통화 결과가 시작할 때 있던 번호인지를 이 시각으로 가른다(ADR 0158).
              updated_at = case when operator_firm_phone.phone_number = excluded.phone_number
                                then operator_firm_phone.updated_at else excluded.updated_at end,
              updated_by_principal_id = excluded.updated_by_principal_id
      `);
      return true;
    });
  }

  async clearPhone(supplierPartyId: bigint, seen?: SeenFirmPhone): Promise<boolean> {
    return this.database.transaction(async (transaction) => {
      await transaction.execute(lockFirm(supplierPartyId));
      const now = await currentPhone(transaction, supplierPartyId);
      if (!now.found) return false;
      if (!isSeen(now.updatedAt, seen)) return true;
      await transaction.execute(sql`delete from app.operator_firm_phone where supplier_party_id = ${supplierPartyId}`);
      return true;
    });
  }
}
