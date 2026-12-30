/** @module 책임: 운영자 칸 수 port를 계정 행 잠금과 `app.account_business_slot_change` 읽기·쓰기로 구현한다(ADR 0146 결정 3). */
import { sql, type SQL } from "drizzle-orm";

import { transactionDatabase, type TransactionHandle } from "../../../../../platform/database/unit-of-work";
import { instantOf, rows, utc } from "../../../infrastructure/drizzle/market-seat-admin-sql";
import type { BusinessSlotStanding } from "../../../shared/business-slots/domain/business-slots";
import { appendBusinessSlotChange, readBusinessSlotStanding } from "../../../shared/business-slots/infrastructure/drizzle/business-slot-queries";
import type { BusinessSlotChangeRecord, BusinessSlotStore } from "../../application/business-slot-store";

interface ChangeRow {
  readonly slots: number;
  readonly previous_slots: number | null;
  readonly changed_at: string;
  readonly changed_by_principal_id: string;
}

function database(transaction: TransactionHandle): { execute(query: SQL): Promise<unknown> } {
  return transactionDatabase(transaction) as { execute(query: SQL): Promise<unknown> };
}

export class DrizzleBusinessSlotStore implements BusinessSlotStore {
  async workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean> {
    return rows(await database(transaction).execute(sql`
      select 1 from app.workspace where workspace_id = ${workspaceId}::bigint
    `)).length > 0;
  }

  async lockWorkspace(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean> {
    return rows(await database(transaction).execute(sql`
      select 1 from app.workspace where workspace_id = ${workspaceId}::bigint for update
    `)).length > 0;
  }

  standing(transaction: TransactionHandle, workspaceId: bigint): Promise<BusinessSlotStanding> {
    return readBusinessSlotStanding(database(transaction), workspaceId);
  }

  async changes(transaction: TransactionHandle, workspaceId: bigint, limit: number): Promise<readonly BusinessSlotChangeRecord[]> {
    // 앞 줄의 값은 자르기 전에 읽는다. 자른 뒤에 읽으면 마지막 줄이 "정한 적 없음"으로 보인다.
    return rows<ChangeRow>(await database(transaction).execute(sql`
      select change.slots, change.previous_slots, ${utc(sql`change.changed_at`)} as changed_at,
             change.changed_by_principal_id::text as changed_by_principal_id
        from (select slots, changed_at, changed_by_principal_id, account_business_slot_change_id,
                     lag(slots) over (order by account_business_slot_change_id) as previous_slots
                from app.account_business_slot_change
               where workspace_id = ${workspaceId}::bigint) change
       order by change.account_business_slot_change_id desc
       limit ${limit}
    `)).map((row) => ({
      slots: row.slots,
      previousSlots: row.previous_slots,
      changedAt: instantOf(row.changed_at),
      actorPrincipalId: BigInt(row.changed_by_principal_id),
    }));
  }

  append(transaction: TransactionHandle, input: Parameters<BusinessSlotStore["append"]>[1]): Promise<void> {
    return appendBusinessSlotChange(database(transaction), input);
  }
}
