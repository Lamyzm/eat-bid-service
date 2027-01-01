/** @module 책임: 통화하면서 보는 글을 `app`의 추가 전용 이력에서 읽고 한 줄씩 더한다(ADR 0158). */
import { operatorCallScriptSchema } from "@eatbid/contracts";
import { sql } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { at, identifier, instantOf, rows, UTC_INSTANT_FORMAT, type AccountDatabase } from "../../../infrastructure/drizzle/account-sql";
import type { CallScriptRecord, CallScriptStore } from "../../application/call-script";

const database = (transaction: TransactionHandle) => transactionDatabase(transaction) as AccountDatabase;

export class DrizzleCallScriptStore implements CallScriptStore {
  async lock(transaction: TransactionHandle): Promise<void> {
    await database(transaction).execute(sql`select pg_advisory_xact_lock(hashtextextended('operator-call-script', 0))`);
  }

  async current(transaction: TransactionHandle): Promise<CallScriptRecord | null> {
    const [row] = rows<{ change_id: string; script: string; changed_at: string; changed_by: string }>(await database(transaction).execute(sql`
      select operator_call_script_change_id::text as change_id, script::text as script,
             to_char(changed_at at time zone 'utc', ${UTC_INSTANT_FORMAT}) as changed_at, changed_by_principal_id::text as changed_by
        from app.operator_call_script_change
       order by operator_call_script_change_id desc
       limit 1
    `));
    return row === undefined ? null : {
      changeId: identifier(row.change_id),
      script: operatorCallScriptSchema.parse(JSON.parse(row.script)),
      changedAt: instantOf(row.changed_at),
      changedByPrincipalId: identifier(row.changed_by),
    };
  }

  async add(transaction: TransactionHandle, input: Parameters<CallScriptStore["add"]>[1]): Promise<bigint> {
    // 글을 먼저 text로 받아야 driver가 이미 만든 JSON 글을 한 번 더 감싸지 않는다.
    const [row] = rows<{ change_id: string }>(await database(transaction).execute(sql`
      insert into app.operator_call_script_change (script, changed_by_principal_id, changed_at)
      values (${JSON.stringify(input.script)}::text::jsonb, ${input.changedByPrincipalId}::bigint, ${at(input.changedAt)})
      returning operator_call_script_change_id::text as change_id
    `));
    if (row === undefined) throw new TypeError("Call script insert returned no row");
    return identifier(row.change_id);
  }
}
