/**
 * @module 책임: 운영자가 업체와 통화하려고 담은 목록, 맡은 사람, 통화와 결과, 통화하면서 보는 글을 소유한다(ADR 0158).
 *
 * 통화 메모는 여기 두지 않고 `operator_note`에 둔다. 메모가 없는 통화는 이 표에만 남으므로, 마지막 연락을 찾을 때는 두 표를 함께 읽는다.
 *
 * 왜 업체는 FK가 없는가: 업체(`core.supplier_party`)는 원천 해석이 소유하는 표다. `app` 표는 core를 번호로만 가리킨다(operator_note와 같은 이유).
 *
 * 모두 운영자 화면에만 보인다. 텔레그램, 로그, 고객 화면, 공개 API에 싣지 않는다(admin-area §9.2).
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, jsonb, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { firmPhoneSourceKnown } from "./operator-firm-phones.js";
import { operatorNote } from "./operator-notes.js";
import { principal } from "./principals.js";

/**
 * 연락하려고 담은 업체와 그 차례다. 지금 값만 둔다 — 빼면 줄을 지운다. 누구와 언제 통화했는지는 `operator_call`에 남는다.
 * 차례는 겹칠 수 있다(새로 담을 때와 차례를 저장할 때 목록 전체를 잠그고 쓴다). 겹치면 먼저 담은 업체가 앞이다.
 */
export const operatorCallListEntry = appSchema.table(
  "operator_call_list_entry",
  {
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).primaryKey(),
    position: integer("position").notNull(),
    addedByPrincipalId: bigint("added_by_principal_id", { mode: "bigint" }).notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "operator_call_list_entry_added_by_fkey",
      columns: [table.addedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    check("operator_call_list_entry_position_positive", sql`${table.position} >= 1`),
  ],
);

/**
 * 업체를 맡은 운영자다. 지금 값만 둔다. 며칠 동안 통화가 없으면 풀리는 규칙은 읽을 때 계산한다 — 시간이 지났다고 줄을 지우는 작업을 두지 않는다.
 */
export const operatorFirmHold = appSchema.table(
  "operator_firm_hold",
  {
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).primaryKey(),
    principalId: bigint("principal_id", { mode: "bigint" }).notNull(),
    heldAt: timestamp("held_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({ name: "operator_firm_hold_principal_fkey", columns: [table.principalId], foreignColumns: [principal.principalId] }),
  ],
);

/**
 * 통화 한 번이다. 시작할 때 줄이 생기고 끝날 때 `ended_at`을, 결과를 남길 때 결과 칸을 한 번만 채운다. 그 뒤로는 고치지 않는다.
 *
 * - 끝나지 않은 통화는 업체마다 하나, 운영자마다 하나다. 두 사람이 같은 업체에 동시에 전화하지 않게 하는 마지막 벽이 이 두 유일 색인이다.
 * - `ended_at`만 있고 `result`가 없으면 결과를 남기지 않고 나간 통화다. 연락한 것으로 세지 않는다.
 * - 결과와 어려워하는 점은 코드로 둔다. 화면 글은 화면이 정한다.
 */
export const operatorCall = appSchema.table(
  "operator_call",
  {
    operatorCallId: bigint("operator_call_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    principalId: bigint("principal_id", { mode: "bigint" }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    // 어느 출처의 번호로 걸었는지다. 통화하는 사이 다른 번호를 골라도 `번호 틀림`이 실제로 건 번호를 지운다. 번호는 적지 않는다. 이 열이 생기기 전의 통화는 null이다.
    phoneSource: varchar("phone_source", { length: 24 }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    result: varchar("result", { length: 24 }),
    difficulties: varchar("difficulties", { length: 24 }).array().notNull().default(sql`'{}'`),
    // 메모를 적었을 때만 있다. 메모 글은 기록 줄이 소유하고, 숨기기도 거기서 한다.
    operatorNoteId: bigint("operator_note_id", { mode: "bigint" }),
  },
  (table) => [
    foreignKey({ name: "operator_call_principal_fkey", columns: [table.principalId], foreignColumns: [principal.principalId] }),
    foreignKey({ name: "operator_call_note_fkey", columns: [table.operatorNoteId], foreignColumns: [operatorNote.operatorNoteId] }),
    uniqueIndex("operator_call_open_firm_key").on(table.supplierPartyId).where(sql`${table.endedAt} is null`),
    uniqueIndex("operator_call_open_principal_key").on(table.principalId).where(sql`${table.endedAt} is null`),
    // 업체의 통화 목록과 마지막 통화는 업체마다 번호가 큰 순으로 읽는다.
    index("operator_call_supplier_party_idx").on(table.supplierPartyId, table.operatorCallId),
    check("operator_call_phone_source_known", firmPhoneSourceKnown(table.phoneSource)),
    check("operator_call_ended_after_started", sql`${table.endedAt} is null or ${table.endedAt} >= ${table.startedAt}`),
    check(
      "operator_call_result_known",
      sql`${table.result} in ('record-sent', 'later', 'not-interested', 'no-answer', 'wrong-number', 'refused')`,
    ),
    check("operator_call_result_when_ended", sql`${table.result} is null or ${table.endedAt} is not null`),
    check(
      "operator_call_details_with_result",
      sql`${table.result} is not null or (${table.operatorNoteId} is null and cardinality(${table.difficulties}) = 0)`,
    ),
    check(
      "operator_call_difficulties_known",
      sql`${table.difficulties} <@ array['choosing-value', 'time', 'few-awards', 'below-floor', 'checking-results']::varchar[]`,
    ),
  ],
);

/**
 * 통화하면서 보는 글의 변경 이력이다. 가장 큰 번호 줄이 지금 글이고 고치지 않는다. 저장소가 공개라 글을 코드나 마이그레이션에 적지 않는다.
 * 줄이 없으면 아직 쓰지 않은 것이고, 코드의 기본 글로 메우지 않는다. 글의 모양은 `packages/contracts`의 통화 글 schema가 권위다.
 */
export const operatorCallScriptChange = appSchema.table(
  "operator_call_script_change",
  {
    operatorCallScriptChangeId: bigint("operator_call_script_change_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity({ name: "operator_call_script_change_id_seq" })
      .primaryKey(),
    script: jsonb("script").notNull(),
    changedByPrincipalId: bigint("changed_by_principal_id", { mode: "bigint" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "operator_call_script_change_changed_by_fkey",
      columns: [table.changedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    check("operator_call_script_change_is_object", sql`jsonb_typeof(${table.script}) = 'object'`),
  ],
);
