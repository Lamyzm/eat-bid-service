/**
 * @module 책임: 운영자가 고객 또는 업체 하나에 남기는 연락 기록과 다시 연락할 날 변경을 추가 전용 표 둘로 소유한다(ADR 0094 결정 2·3, admin-ia spec §3).
 *
 * 왜 고객과 업체가 한 표인가: 연락 기록 판은 고객 화면과 업체 화면에서 같은 꼴이고 같은 규칙(숨기기·다시 연락할 날)을 따른다. 대상만 다르므로
 * 대상 열 둘 가운데 정확히 하나를 채운다. 고객 기록과 업체 기록은 읽을 때 합치지 않는다 — 업체가 고객 사업장이 되어도 업체의 기록과 날은 그대로다.
 *
 * 왜 업체는 FK가 없는가: 업체(`core.supplier_party`)는 원천 해석이 소유하는 표다. `app` 표들은 core를 번호로만 가리킨다(registered_business와 같은 이유).
 *
 * 연락 기록 글은 운영자 화면에만 보인다. 텔레그램 사건 표(`operator_event`)나 로그·고객 화면·공개 API에 싣지 않는다(admin-area §9.2).
 */
import { sql } from "drizzle-orm";
import { bigint, check, date, foreignKey, index, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

/** 연락 방법이다. `phone` 전화, `message` 문자·카톡, `memo` 연락 없이 적어 두는 메모. */
export const OPERATOR_NOTE_CHANNELS = ["phone", "message", "memo"] as const;
export type OperatorNoteChannel = (typeof OPERATOR_NOTE_CHANNELS)[number];

/** 기록 글의 글자 수 상한이다. 계약(`operatorNoteBodySchema`)과 같은 값이다. */
export const OPERATOR_NOTE_BODY_MAX_LENGTH = 1000;

/**
 * 연락 기록이다. 고치지 않는다 — 잘못 남긴 줄은 `숨기기`로 글만 감추고 줄과 처리자는 남긴다. 숨긴 글은 검색하지 않는다.
 * #567이 정하는 보존 기간이 지나면 파기 작업이 행을 지운다(고치지 않음과 파기는 다른 규칙이다).
 */
export const operatorNote = appSchema.table(
  "operator_note",
  {
    operatorNoteId: bigint("operator_note_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }),
    channel: varchar("channel", { length: 16 }).notNull(),
    body: text("body").notNull(),
    writtenByPrincipalId: bigint("written_by_principal_id", { mode: "bigint" }).notNull(),
    writtenAt: timestamp("written_at", { withTimezone: true }).notNull(),
    // 남기기를 다시 보내도(느린 망에서 두 번 누름) 한 줄이다.
    requestId: uuid("request_id").notNull(),
    retractedAt: timestamp("retracted_at", { withTimezone: true }),
    retractedByPrincipalId: bigint("retracted_by_principal_id", { mode: "bigint" }),
  },
  (table) => [
    foreignKey({ name: "operator_note_workspace_fkey", columns: [table.workspaceId], foreignColumns: [workspace.workspaceId] }),
    foreignKey({ name: "operator_note_written_by_fkey", columns: [table.writtenByPrincipalId], foreignColumns: [principal.principalId] }),
    foreignKey({ name: "operator_note_retracted_by_fkey", columns: [table.retractedByPrincipalId], foreignColumns: [principal.principalId] }),
    uniqueIndex("operator_note_request_key").on(table.requestId),
    // 판은 대상마다 최근 순으로 읽고, `마지막 연락`은 대상마다 가장 큰 번호 줄이다.
    index("operator_note_workspace_idx").on(table.workspaceId, table.operatorNoteId).where(sql`${table.workspaceId} is not null`),
    index("operator_note_supplier_party_idx").on(table.supplierPartyId, table.operatorNoteId)
      .where(sql`${table.supplierPartyId} is not null`),
    check("operator_note_one_target", sql`(${table.workspaceId} is null) <> (${table.supplierPartyId} is null)`),
    check("operator_note_channel_known", sql`${table.channel} in ('phone', 'message', 'memo')`),
    check("operator_note_body_length", sql`char_length(${table.body}) between 1 and 1000`),
    check("operator_note_retraction_pair", sql`(${table.retractedAt} is null) = (${table.retractedByPrincipalId} is null)`),
  ],
);

/**
 * 다시 연락할 날의 변경 이력이다. 대상마다 가장 큰 번호 줄이 지금 값이고, `next_contact_on`이 비어 있으면 날을 비운 것(`정하지 않음`)이다.
 * 같은 거래로 남긴 기록이 있으면 그 기록을 가리킨다. 날이 바뀌지 않은 기록은 줄을 남기지 않는다. 기록을 숨겨도 날은 바뀌지 않는다.
 */
export const operatorFollowUpChange = appSchema.table(
  "operator_follow_up_change",
  {
    // 표·열 이름이 길어 identity sequence 이름이 63자에 가깝다. 이름을 고정해 스냅숏과 DB가 같은 이름을 갖게 한다.
    operatorFollowUpChangeId: bigint("operator_follow_up_change_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity({ name: "operator_follow_up_change_id_seq" })
      .primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }),
    // KST 날짜다. 시각이 아니라 그날 하루가 약속이다.
    nextContactOn: date("next_contact_on", { mode: "string" }),
    operatorNoteId: bigint("operator_note_id", { mode: "bigint" }),
    changedByPrincipalId: bigint("changed_by_principal_id", { mode: "bigint" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({ name: "operator_follow_up_change_workspace_fkey", columns: [table.workspaceId], foreignColumns: [workspace.workspaceId] }),
    foreignKey({
      name: "operator_follow_up_change_note_fkey",
      columns: [table.operatorNoteId],
      foreignColumns: [operatorNote.operatorNoteId],
    }),
    foreignKey({
      name: "operator_follow_up_change_changed_by_fkey",
      columns: [table.changedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    index("operator_follow_up_change_workspace_idx").on(table.workspaceId, table.operatorFollowUpChangeId)
      .where(sql`${table.workspaceId} is not null`),
    index("operator_follow_up_change_supplier_party_idx").on(table.supplierPartyId, table.operatorFollowUpChangeId)
      .where(sql`${table.supplierPartyId} is not null`),
    check("operator_follow_up_change_one_target", sql`(${table.workspaceId} is null) <> (${table.supplierPartyId} is null)`),
  ],
);
