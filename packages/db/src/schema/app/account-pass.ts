/**
 * @module 책임: 계정(workspace)이 값을 받는 조건인 이용권 기간과, 운영자가 그 기간을 발급·연장·취소·해지한 기록을 사용자 작성
 * 상태로 소유한다(ADR 0089 결정 1·2·8).
 *
 * 기간은 `starts_at`·`ends_at` 두 열이고 판정은 반열림 `[시작, 끝)`이다(`market_seat`과 같은 이유 — Drizzle이 range 타입을
 * 선언하지 못하고, 서버가 `timestamptz`를 Temporal.Instant로 옮기는 경로가 이미 있다). 끝은 KST 자정이고 화면은 끝 − 1일을
 * 만료일로 읽는다.
 *
 * 한 계정의 살아 있는(취소되지 않은) 기간끼리 겹치지 않는다는 제약은 이 파일에 보이지 않는다. 부분 exclusion constraint는 Drizzle
 * 스키마로 선언할 수 없어 `drizzle-kit generate --custom` 마이그레이션 SQL에 있다. 이름은 `account_pass_no_overlap`이고 통합 테스트가
 * 살아 있는지 지킨다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, text, timestamp, uniqueIndex, uuid, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

/**
 * 이용권 한 줄은 계정 하나가 기간 하나 동안 값을 받는 것이다. 발급은 첫 줄, 연장은 앞 줄 끝에 이어 붙는 새 줄이다.
 *
 * 행을 지우지 않는다. 취소는 `canceled_at`을 채워 판정과 겹침 제약에서 빼고, 해지는 끝을 해지 시각으로 자른다(시작 전인 줄은
 * 시작 시각으로 잘라 빈 기간이 된다). 무엇을 언제 바꿨는지는 `account_pass_event`가 남긴다.
 */
export const accountPass = appSchema.table(
  "account_pass",
  {
    accountPassId: bigint("account_pass_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
    // 발급·연장 사유다. 해지 사유(`account_pass_event`)와 묶음이 달라 같은 낱말이어도 섞지 않는다(#410).
    reason: varchar("reason", { length: 16 }).notNull(),
    // 입금자 이름이다. 통장에 찍힌 글자 그대로라 정체성이 아니고 운영자 검색 재료일 뿐이다(AGENTS 2).
    payerName: text("payer_name"),
    memo: text("memo"),
    // 일괄 연장의 요청 id다. 같은 id를 다시 보내면 이미 늘린 계정은 건너뛴다.
    requestId: uuid("request_id"),
    // 비어 있으면 운영자가 아니라 이용권 옮기기 마이그레이션이 만든 줄이다(ADR 0089 결정 8).
    createdByPrincipalId: bigint("created_by_principal_id", { mode: "bigint" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    canceledAt: timestamp("canceled_at", { withTimezone: true }),
    canceledByPrincipalId: bigint("canceled_by_principal_id", { mode: "bigint" }),
  },
  (table) => [
    // 운영자 FK 둘이 같은 표를 가리켜 자동 이름이 해시로 나온다. 뒤 마이그레이션이 이름을 맞힐 수 있게 고정한다.
    foreignKey({
      name: "account_pass_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "account_pass_created_by_principal_fkey",
      columns: [table.createdByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "account_pass_canceled_by_principal_fkey",
      columns: [table.canceledByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    // 판정은 "이 계정에 지금 시각을 품는 줄이 있나"이고, 연장은 "이 계정의 가장 늦은 끝"을 읽는다.
    index("account_pass_workspace_ends_idx").on(table.workspaceId, table.endsAt),
    // 일괄 연장을 다시 보내도 한 계정에 같은 요청의 줄은 하나다. 취소된 줄도 남겨 둔다 — 무른 연장이 재전송으로 되살아나지 않게.
    uniqueIndex("account_pass_request_key")
      .on(table.workspaceId, table.requestId)
      .where(sql`${table.requestId} is not null`),
    check("account_pass_reason_known", sql`${table.reason} in ('payment', 'pilot', 'free', 'correction')`),
    check("account_pass_period_order", sql`${table.startsAt} <= ${table.endsAt}`),
    // 취소한 시각과 운영자는 함께 있거나 함께 없다.
    check(
      "account_pass_canceled_complete",
      sql`(${table.canceledAt} is null) = (${table.canceledByPrincipalId} is null)`,
    ),
  ],
);

/**
 * 이용권의 옮김·발급·연장·취소·해지를 누가, 왜 했는지 더하기만 하는 기록이다.
 *
 * 해지는 이용권 줄의 끝을 고쳐 쓰므로 그 줄만으로는 "언제 누가 줄였나"가 사라진다. 환불 판단과 분쟁의 1차 자료라 바꾸기 전과 뒤의 끝을
 * 함께 남긴다. 만료는 기록하지 않는다 — 기간이 지나면 저절로 끝나는 것이 설계라 쓸 주체가 없다(치우는 예약 작업을 두지 않는다).
 */
export const accountPassEvent = appSchema.table(
  "account_pass_event",
  {
    accountPassEventId: bigint("account_pass_event_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    accountPassId: bigint("account_pass_id", { mode: "bigint" }).notNull(),
    // 이력을 계정 단위로 읽으므로 이용권 줄을 거치지 않게 함께 둔다.
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    kind: varchar("kind", { length: 16 }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    // 비어 있으면 이용권 옮기기 마이그레이션이 한 일이다.
    actorPrincipalId: bigint("actor_principal_id", { mode: "bigint" }),
    // 발급·연장·옮김은 발급 사유, 해지는 해지 사유, 취소는 사유가 없다. 묶음은 아래 check가 `kind`로 가른다.
    reason: varchar("reason", { length: 16 }),
    payerName: text("payer_name"),
    memo: text("memo"),
    previousEndsAt: timestamp("previous_ends_at", { withTimezone: true }),
    nextEndsAt: timestamp("next_ends_at", { withTimezone: true }),
    requestId: uuid("request_id"),
  },
  (table) => [
    foreignKey({
      name: "account_pass_event_account_pass_fkey",
      columns: [table.accountPassId],
      foreignColumns: [accountPass.accountPassId],
    }),
    foreignKey({
      name: "account_pass_event_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "account_pass_event_actor_fkey",
      columns: [table.actorPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    index("account_pass_event_workspace_idx").on(table.workspaceId, table.occurredAt),
    check(
      "account_pass_event_kind_known",
      sql`${table.kind} in ('migrated', 'granted', 'extended', 'canceled', 'terminated')`,
    ),
    // 사람이 한 일에는 운영자가 남고, 옮김에만 운영자가 없다.
    check("account_pass_event_actor_present", sql`(${table.actorPrincipalId} is null) = (${table.kind} = 'migrated')`),
    // 해지 사유를 발급 사유 묶음과 섞지 않는다. 같은 `correction`이어도 어느 동작의 사유인지가 `kind`로 남는다(#410).
    check(
      "account_pass_event_reason_matches_kind",
      sql`case
        when ${table.kind} in ('migrated', 'granted', 'extended') then ${table.reason} in ('payment', 'pilot', 'free', 'correction')
        when ${table.kind} = 'terminated' then ${table.reason} in ('refund', 'correction', 'other')
        else ${table.reason} is null
      end`,
    ),
  ],
);
