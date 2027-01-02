/** @module 책임: 업체 통화 쓰기 port를 `app`의 목록·맡기·통화 표와 연락 기록 쓰기로 구현한다(ADR 0158). */
import { randomUUID } from "node:crypto";

import { operatorCallResultSchema, operatorFirmPhoneSourceKindSchema } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";
import { sql } from "drizzle-orm";

import { bigintArrayLiteral, textArrayLiteral } from "../../../../../platform/database/sql-values";
import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { at, identifier, instantOf, rows, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import { writeFirmDecline } from "../../../infrastructure/drizzle/drizzle-operator-firm-sales-store";
import { firmNoteLockKey, insertFollowUpChange, insertNote } from "../../../infrastructure/drizzle/drizzle-operator-note-store";
import { clearRefusedFirmPhones, clearWrongFirmPhone } from "../../../shared/firm-phones/infrastructure/drizzle/firm-phone-sql";
import type { FirmCallStore, OwnCallRecord } from "../../application/firm-call-store";

type Input<Method extends keyof FirmCallStore> = Parameters<FirmCallStore[Method]>[1];

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;

async function lock(transaction: TransactionHandle, key: string): Promise<void> {
  await database(transaction).execute(sql`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
}

export class DrizzleFirmCallStore implements FirmCallStore {
  lockOperator(transaction: TransactionHandle, principalId: bigint): Promise<void> {
    return lock(transaction, `operator-call:operator:${principalId}`);
  }

  lockFirm(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void> {
    return lock(transaction, firmNoteLockKey(supplierPartyId));
  }

  lockList(transaction: TransactionHandle): Promise<void> {
    return lock(transaction, "operator-call:list");
  }

  async addToList(transaction: TransactionHandle, input: Input<"addToList">): Promise<void> {
    await database(transaction).execute(sql`
      insert into app.operator_call_list_entry (supplier_party_id, position, added_by_principal_id, added_at)
      select ${input.supplierPartyId}::bigint, coalesce(max(position), 0) + 1, ${input.principalId}::bigint, ${at(input.at)}
        from app.operator_call_list_entry
    `);
  }

  async removeFromList(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void> {
    await database(transaction).execute(sql`delete from app.operator_call_list_entry where supplier_party_id = ${supplierPartyId}::bigint`);
  }

  async saveOrder(transaction: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<void> {
    await database(transaction).execute(sql`
      update app.operator_call_list_entry entry
         set position = ordered.position
        from unnest(${bigintArrayLiteral(supplierPartyIds)}::bigint[]) with ordinality as ordered(supplier_party_id, position)
       where entry.supplier_party_id = ordered.supplier_party_id
    `);
  }

  async hold(transaction: TransactionHandle, input: Input<"hold">): Promise<void> {
    await database(transaction).execute(sql`
      insert into app.operator_firm_hold (supplier_party_id, principal_id, held_at)
      values (${input.supplierPartyId}::bigint, ${input.principalId}::bigint, ${at(input.at)})
      on conflict (supplier_party_id) do update set principal_id = excluded.principal_id, held_at = excluded.held_at
    `);
  }

  async releaseHold(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void> {
    await database(transaction).execute(sql`delete from app.operator_firm_hold where supplier_party_id = ${supplierPartyId}::bigint`);
  }

  async closeOpenCalls(transaction: TransactionHandle, input: Input<"closeOpenCalls">): Promise<void> {
    await database(transaction).execute(sql`
      update app.operator_call
         set ended_at = greatest(started_at, ${at(input.at)})
       where ended_at is null and (principal_id = ${input.principalId}::bigint or supplier_party_id = ${input.supplierPartyId}::bigint)
    `);
  }

  async startCall(transaction: TransactionHandle, input: Input<"startCall">): Promise<bigint> {
    const [row] = rows<{ call_id: string }>(await database(transaction).execute(sql`
      insert into app.operator_call (supplier_party_id, principal_id, started_at, phone_source)
      values (${input.supplierPartyId}::bigint, ${input.principalId}::bigint, ${at(input.at)}, ${input.phoneSource})
      returning operator_call_id::text as call_id
    `));
    if (row === undefined) throw new TypeError("Operator call insert returned no row");
    return identifier(row.call_id);
  }

  async ownCall(transaction: TransactionHandle, callId: bigint, principalId: bigint): Promise<OwnCallRecord | null> {
    const [row] = rows<{
      supplier_party_id: string; started_at: string; phone_source: string | null; result: string | null;
    }>(await database(transaction).execute(sql`
      select supplier_party_id::text, to_char(started_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as started_at, phone_source, result
        from app.operator_call
       where operator_call_id = ${callId}::bigint and principal_id = ${principalId}::bigint
    `));
    return row === undefined ? null : {
      supplierPartyId: identifier(row.supplier_party_id),
      startedAt: instantOf(row.started_at),
      phoneSource: row.phone_source === null ? null : operatorFirmPhoneSourceKindSchema.parse(row.phone_source),
      result: row.result === null ? null : operatorCallResultSchema.parse(row.result),
    };
  }

  async leaveCall(transaction: TransactionHandle, callId: bigint, leftAt: Temporal.Instant): Promise<void> {
    await database(transaction).execute(sql`
      update app.operator_call set ended_at = greatest(started_at, ${at(leftAt)}) where operator_call_id = ${callId}::bigint and ended_at is null
    `);
  }

  async recordResult(transaction: TransactionHandle, input: Input<"recordResult">): Promise<void> {
    await database(transaction).execute(sql`
      update app.operator_call
         set ended_at = coalesce(ended_at, greatest(started_at, ${at(input.at)})),
             result = ${input.result},
             difficulties = ${textArrayLiteral([...new Set(input.difficulties)])}::varchar[],
             operator_note_id = ${input.noteId}::bigint
       where operator_call_id = ${input.callId}::bigint and result is null
    `);
  }

  addPhoneNote(transaction: TransactionHandle, input: Input<"addPhoneNote">): Promise<bigint> {
    return insertNote(database(transaction), {
      target: { kind: "firm", supplierPartyId: input.supplierPartyId },
      channel: "phone",
      body: input.body,
      actorPrincipalId: input.principalId,
      writtenAt: at(input.at),
      // 다시 보낸 결과는 통화 줄이 걸러 낸다. 기록 표의 요청 번호는 비울 수 없어 새로 만든다.
      requestId: randomUUID(),
    });
  }

  changeNextContact(transaction: TransactionHandle, input: Input<"changeNextContact">): Promise<void> {
    return insertFollowUpChange(database(transaction), {
      target: { kind: "firm", supplierPartyId: input.supplierPartyId },
      nextContactOn: input.nextContactOn,
      noteId: input.noteId,
      actorPrincipalId: input.principalId,
      changedAt: at(input.at),
    });
  }

  async declineFirm(transaction: TransactionHandle, input: Input<"declineFirm">): Promise<void> {
    await writeFirmDecline(database(transaction), input.supplierPartyId, { declined: true, reason: input.reason }, input.principalId);
  }

  clearWrongPhone(transaction: TransactionHandle, input: Input<"clearWrongPhone">): Promise<void> {
    return clearWrongFirmPhone(database(transaction), {
      supplierPartyId: input.supplierPartyId, source: input.phoneSource, startedAt: input.startedAt, at: at(input.at),
    });
  }

  clearRefusedPhones(transaction: TransactionHandle, input: Input<"clearRefusedPhones">): Promise<void> {
    return clearRefusedFirmPhones(database(transaction), { supplierPartyId: input.supplierPartyId, at: at(input.at) });
  }
}
