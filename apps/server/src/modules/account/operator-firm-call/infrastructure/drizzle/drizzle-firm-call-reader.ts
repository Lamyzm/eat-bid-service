/** @module 책임: 업체 통화의 지금 상태를 `app`의 목록·통화·연락 기록과 `core` 업체에서 읽는다(ADR 0158). */
import { auctionItemAtomSchema, operatorCallDifficultySchema, operatorCallResultSchema } from "@eatbid/contracts";
import { sql } from "drizzle-orm";

import { AUTH_IDENTITY_ISSUER, AUTH_IDENTITY_PROVIDER } from "../../../../../platform/auth/auth-identity";
import { isCustomerWorkspace } from "../../../../../platform/database/customer-workspace";
import { bigintArrayLiteral } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { kstDate } from "../../../../procurement/domain/kst-day";
import { identifier, instantOf, rows, textArray, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import { contactCall, contactNote, latestFirmContactSql } from "../../../shared/firm-contacts/infrastructure/drizzle/latest-firm-contact-sql";
import { firmPhoneSourceOf, joinChosenFirmPhone } from "../../../shared/firm-phones/infrastructure/drizzle/firm-phone-sql";
import type { EndedFirmCall, FirmCallReader, FirmCallState, FirmLastContact } from "../../application/firm-call-reader";

interface StateRow {
  readonly supplier_party_id: string;
  readonly supplier_label: string | null;
  readonly in_list: boolean;
  readonly declined: boolean;
  readonly phone_number: string | null;
  readonly phone_source: string | null;
  readonly phone_source_text: string | null;
  readonly phone_confirmed_on: string | null;
  readonly phone_updated_at: string | null;
  readonly next_contact_on: string | null;
  readonly next_contact_changed_at: string | null;
  readonly contact_kind: string | null;
  readonly contact_result: string | null;
  readonly contact_channel: string | null;
  readonly contacted_at: string | null;
  readonly contact_principal_id: string | null;
  readonly hold_principal_id: string | null;
  readonly hold_latest_at: string | null;
  readonly open_call_id: string | null;
  readonly open_call_principal_id: string | null;
  readonly open_call_started_at: string | null;
}

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;
const utc = (column: ReturnType<typeof sql>) => sql`to_char(${column} at time zone 'utc', ${UTC_INSTANT_FORMAT})`;

function lastContactOf(row: StateRow): FirmLastContact | null {
  if (row.contact_kind === null || row.contacted_at === null || row.contact_principal_id === null) return null;
  const common = { at: instantOf(row.contacted_at), principalId: identifier(row.contact_principal_id) };
  if (row.contact_kind === "call") return { kind: "call", result: operatorCallResultSchema.parse(row.contact_result), ...common };
  if (row.contact_channel !== "phone" && row.contact_channel !== "message") throw new TypeError("Firm contact channel is invalid");
  return { kind: "note", channel: row.contact_channel, ...common };
}

function stateOf(row: StateRow): FirmCallState {
  return {
    supplierPartyId: identifier(row.supplier_party_id),
    supplierLabel: row.supplier_label,
    inList: row.in_list,
    declined: row.declined,
    phone: row.phone_number === null || row.phone_source === null || row.phone_updated_at === null ? null : {
      phoneNumber: row.phone_number,
      source: firmPhoneSourceOf(row.phone_source, row.phone_source_text),
      confirmedOn: row.phone_confirmed_on === null ? null : kstDate(row.phone_confirmed_on),
      updatedAt: instantOf(row.phone_updated_at),
    },
    nextContactOn: row.next_contact_on === null ? null : kstDate(row.next_contact_on),
    nextContactChangedAt: row.next_contact_changed_at === null ? null : instantOf(row.next_contact_changed_at),
    lastContact: lastContactOf(row),
    hold: row.hold_principal_id === null || row.hold_latest_at === null
      ? null
      : { principalId: identifier(row.hold_principal_id), latestAt: instantOf(row.hold_latest_at) },
    openCall: row.open_call_id === null || row.open_call_principal_id === null || row.open_call_started_at === null ? null : {
      callId: identifier(row.open_call_id),
      principalId: identifier(row.open_call_principal_id),
      startedAt: instantOf(row.open_call_started_at),
    },
  };
}

export class DrizzleFirmCallReader implements FirmCallReader {
  async listEntries(transaction: TransactionHandle): ReturnType<FirmCallReader["listEntries"]> {
    return rows<{ supplier_party_id: string; has_phone: boolean }>(await database(transaction).execute(sql`
      select entry.supplier_party_id::text, phone.supplier_party_id is not null as has_phone
        from app.operator_call_list_entry entry
        ${joinChosenFirmPhone(sql`entry.supplier_party_id`)}
       order by entry.position, entry.added_at, entry.supplier_party_id
    `)).map((row) => ({ supplierPartyId: identifier(row.supplier_party_id), hasPhone: row.has_phone }));
  }

  async states(transaction: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, FirmCallState>> {
    if (supplierPartyIds.length === 0) return new Map();
    const found = rows<StateRow>(await database(transaction).execute(sql`
      select party.supplier_party_id::text,
             label.supplier_label,
             entry.supplier_party_id is not null as in_list,
             coalesce(decline.declined, false) as declined,
             phone.phone_number, phone.source as phone_source, phone.source_text as phone_source_text,
             phone.confirmed_on::text as phone_confirmed_on,
             ${utc(sql`phone.updated_at`)} as phone_updated_at,
             follow_up.next_contact_on::text as next_contact_on,
             ${utc(sql`follow_up.changed_at`)} as next_contact_changed_at,
             contact.kind as contact_kind, contact.result as contact_result, contact.channel as contact_channel,
             ${utc(sql`contact.contacted_at`)} as contacted_at, contact.principal_id::text as contact_principal_id,
             hold.principal_id::text as hold_principal_id,
             -- 통화를 시작하면 맡은 시각도 새로 적으므로 통화에 딸린 메모는 세지 않는다. 메모를 적었는지에 따라 기한이 달라지지 않게 한다.
             ${utc(sql`greatest(hold.held_at, (
               select max(note.written_at)
                 from app.operator_note note
                where note.supplier_party_id = hold.supplier_party_id
                  and note.written_by_principal_id = hold.principal_id
                  and ${contactNote(sql`note`)}
             ))`)} as hold_latest_at,
             open_call.operator_call_id::text as open_call_id, open_call.principal_id::text as open_call_principal_id,
             ${utc(sql`open_call.started_at`)} as open_call_started_at
        from core.supplier_party party
        left join app.operator_call_list_entry entry on entry.supplier_party_id = party.supplier_party_id
        ${joinChosenFirmPhone(sql`party.supplier_party_id`)}
        left join app.operator_firm_hold hold on hold.supplier_party_id = party.supplier_party_id
        left join app.operator_call open_call on open_call.supplier_party_id = party.supplier_party_id and open_call.ended_at is null
        left join lateral (
          select change.declined from app.sales_decline_change change
           where change.supplier_party_id = party.supplier_party_id
           order by change.sales_decline_change_id desc limit 1
        ) decline on true
        left join lateral (
          select change.next_contact_on, change.changed_at from app.operator_follow_up_change change
           where change.supplier_party_id = party.supplier_party_id
           order by change.operator_follow_up_change_id desc limit 1
        ) follow_up on true
        left join lateral (${latestFirmContactSql(sql`party.supplier_party_id`)}) contact on true
        -- 업체 한 곳 화면과 같은 규칙으로 고른 상호다. 같은 업체를 두 화면이 다르게 부르지 않는다.
        left join lateral (
          select bid.supplier_label from core.bid_submission bid
           where bid.supplier_party_id = party.supplier_party_id and bid.supplier_label is not null and bid.supplier_label <> ''
           order by bid.opened_at desc limit 1
        ) label on true
       where party.supplier_party_id = any(${bigintArrayLiteral(supplierPartyIds)}::bigint[])
    `));
    return new Map(found.map(stateOf).map((state) => [state.supplierPartyId, state]));
  }

  async recordSentFirms(transaction: TransactionHandle): ReturnType<FirmCallReader["recordSentFirms"]> {
    return rows<{ supplier_party_id: string; sent_on: string }>(await database(transaction).execute(sql`
      select call.supplier_party_id::text, (max(call.started_at) at time zone 'Asia/Seoul')::date::text as sent_on
        from app.operator_call call
       where call.result = 'record-sent'
       group by call.supplier_party_id
       order by max(call.started_at) desc, call.supplier_party_id
    `)).map((row) => ({ supplierPartyId: identifier(row.supplier_party_id), sentOn: kstDate(row.sent_on) }));
  }

  async contactedFirms(transaction: TransactionHandle): ReturnType<FirmCallReader["contactedFirms"]> {
    return rows<{ supplier_party_id: string; last_contacted_on: string | null; next_contact_on: string | null }>(await database(transaction).execute(sql`
      with contact as (
        select call.supplier_party_id, call.started_at as contacted_at from app.operator_call call where ${contactCall(sql`call`)}
        union all
        select note.supplier_party_id, note.written_at from app.operator_note note
         where note.supplier_party_id is not null and ${contactNote(sql`note`)}
      ),
      last_contact as (
        select supplier_party_id, max(contacted_at) as contacted_at from contact group by supplier_party_id
      ),
      follow_up as (
        select distinct on (change.supplier_party_id) change.supplier_party_id, change.next_contact_on
          from app.operator_follow_up_change change
         where change.supplier_party_id is not null
         order by change.supplier_party_id, change.operator_follow_up_change_id desc
      )
      select supplier_party_id::text, (last_contact.contacted_at at time zone 'Asia/Seoul')::date::text as last_contacted_on,
             follow_up.next_contact_on::text as next_contact_on
        from last_contact
        full join follow_up using (supplier_party_id)
       where last_contact.contacted_at is not null or follow_up.next_contact_on is not null
       order by supplier_party_id
    `)).map((row) => ({
      supplierPartyId: identifier(row.supplier_party_id),
      lastContactedOn: row.last_contacted_on === null ? null : kstDate(row.last_contacted_on),
      nextContactOn: row.next_contact_on === null ? null : kstDate(row.next_contact_on),
    }));
  }

  async accountSeats(transaction: TransactionHandle): ReturnType<FirmCallReader["accountSeats"]> {
    return rows<{ workspace_id: string; area_code_value_id: string; item: string }>(await database(transaction).execute(sql`
      select seat.workspace_id::text, seat.region_code_value_id::text as area_code_value_id, item.code::text as item
        from app.account_seat seat
        join core.code_value item on item.code_value_id = seat.item_code_value_id
       where seat.removed_at is null and ${isCustomerWorkspace(sql`seat.workspace_id`)}
       order by seat.added_at, seat.account_seat_id
    `)).map((row) => ({
      workspaceId: identifier(row.workspace_id),
      areaCodeValueId: identifier(row.area_code_value_id),
      item: auctionItemAtomSchema.parse(row.item),
    }));
  }

  async operators(transaction: TransactionHandle): ReturnType<FirmCallReader["operators"]> {
    return rows<{ principal_id: string; name: string | null }>(await database(transaction).execute(sql`
      select operator.principal_id::text, nullif(btrim(auth_user.name), '') as name
        from (select distinct principal_id from app.operator_grant) operator
        left join app.identity_subject identity
          on identity.principal_id = operator.principal_id
         and identity.provider = ${AUTH_IDENTITY_PROVIDER}
         and identity.issuer = ${AUTH_IDENTITY_ISSUER}
        left join app.auth_user auth_user on auth_user.id = identity.subject
       order by operator.principal_id
    `)).map((row) => ({ principalId: identifier(row.principal_id), name: row.name }));
  }

  async endedCalls(transaction: TransactionHandle, supplierPartyId: bigint, limit: number): Promise<readonly EndedFirmCall[]> {
    return rows<{
      call_id: string;
      principal_id: string;
      started_at: string;
      ended_at: string;
      result: string | null;
      difficulties: readonly string[] | string;
      note_id: string | null;
    }>(await database(transaction).execute(sql`
      select call.operator_call_id::text as call_id, call.principal_id::text, ${utc(sql`call.started_at`)} as started_at,
             ${utc(sql`call.ended_at`)} as ended_at, call.result, call.difficulties::text[] as difficulties, call.operator_note_id::text as note_id
        from app.operator_call call
       where call.supplier_party_id = ${supplierPartyId}::bigint and call.ended_at is not null
       order by call.operator_call_id desc
       limit ${limit}
    `)).map((row) => ({
      callId: identifier(row.call_id),
      principalId: identifier(row.principal_id),
      startedAt: instantOf(row.started_at),
      endedAt: instantOf(row.ended_at),
      result: row.result === null ? null : operatorCallResultSchema.parse(row.result),
      difficulties: textArray(row.difficulties).map((difficulty) => operatorCallDifficultySchema.parse(difficulty)),
      noteId: row.note_id === null ? null : identifier(row.note_id),
    }));
  }
}
