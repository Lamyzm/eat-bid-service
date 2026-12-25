/**
 * @module 책임: 계정의 지금 칸 수와 등록된 사업장 수를 읽고 칸 수 한 줄을 더하는 SQL을 소유한다(ADR 0146 결정 1).
 *
 * 이용권 발급과 칸 수 바꾸기가 함께 쓴다. 둘 다 계정 행을 `FOR UPDATE`로 잠근 transaction 안에서 부른다 — 읽은 칸 수와 더하는 줄 사이에 다른
 * 운영자나 고객의 등록이 끼어들면 같은 값을 두 번 저장하거나 옛 사업장 수로 정하게 된다.
 *
 * "지금 칸 수는 가장 나중 줄"이라는 규칙을 account의 칸 초과 사건(`operator-event-queries.ts`)도 직접 읽는다. 이 규칙을 바꾸면 그 문장도 함께 바꾼다.
 */
import type { Temporal } from "@eatbid/domain";
import { sql, type SQL } from "drizzle-orm";

import { firstRow } from "../../../../../../platform/database/sql-values";
import type { BusinessSlotStanding } from "../../domain/business-slots";

/** 이 파일의 문장만 실행하는 좁은 손잡이다. transaction을 여닫는 일은 부르는 쪽이 맡는다. */
interface SlotDatabase {
  execute(query: SQL): Promise<unknown>;
}

export async function readBusinessSlotStanding(database: SlotDatabase, workspaceId: bigint): Promise<BusinessSlotStanding> {
  const row = await firstRow<{ readonly slots: number | null; readonly active_business_count: number }>(database, sql`
    select (select change.slots
              from app.account_business_slot_change change
             where change.workspace_id = ${workspaceId}::bigint
             order by change.account_business_slot_change_id desc
             limit 1) as slots,
           (select count(*)::int
              from app.registered_business registration
             where registration.workspace_id = ${workspaceId}::bigint and registration.revoked_at is null) as active_business_count
  `);
  if (row === undefined) throw new TypeError("Business slot standing row is missing");
  return { slots: row.slots, activeBusinessCount: row.active_business_count };
}

export async function appendBusinessSlotChange(database: SlotDatabase, input: {
  readonly workspaceId: bigint;
  readonly slots: number;
  readonly actorPrincipalId: bigint;
  readonly at: Temporal.Instant;
}): Promise<void> {
  await database.execute(sql`
    insert into app.account_business_slot_change (workspace_id, slots, changed_by_principal_id, changed_at)
    values (${input.workspaceId}::bigint, ${input.slots}, ${input.actorPrincipalId}::bigint, ${input.at.toString()}::timestamptz)
  `);
}
