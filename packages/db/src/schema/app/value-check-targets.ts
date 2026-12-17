/**
 * @module 책임: 운영자가 재생 성적을 보려고 "확인 대상"으로 넣은 업체 한 곳(`app.value_check_target`)과 넣고 뺀 사람·시각·까닭을 소유한다.
 *
 * 고객이 아닌 업체의 성적은 운영 mart에 두지 않는다 — 영업 상담 중인 업체를 운영자가 한 곳씩 넣을 때만 계산한다(ADR 0090 결정 6·8,
 * domain-and-data §7). 넣는 것은 사람의 판단이라 사용자 작성 상태로 `app`에 둔다(AGENTS 1). 계산 상태(대기·계산 중·끝·실패)는 이 표에
 * 두지 않는다 — dataplane은 `app`에 쓰지 않으므로 상태는 mart의 build 원장과 `mart.value_model_score_target`에서 파생한다.
 *
 * 사업자번호는 운영자가 넣은 글을 정규화한 열 자리이고, 업체 번호는 넣을 때 서버가 `registered-business-queries.ts`의 대조 규칙으로
 * 정한 것이다. 등록 사업자와 달리 업체 번호를 저장하는 까닭은 확인 대상이 "이미 eaT에 투찰 기록이 있는 업체"여야만 뜻이 있어서다 —
 * 대조가 안 되는 번호는 넣지 않으므로 나중 관측으로 저절로 이어질 일이 없다.
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, foreignKey, index, smallint, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

/** 까닭 글의 상한이다. 영업 메모 한두 줄이면 된다. */
/**
 * 재생할 개찰 달 수다. 기본은 지난 1년이고, 운영자가 영업 상담에서 더 긴 기간을 고르면 2·3년으로 넣는다(#1041, 사장님 2026-12-17).
 * 끝난 달 기준이고 dataplane은 12달씩 끊어 재생한다 — 덩이마다 같은 읽기 창이라 메모리 한도가 기간에 따라 커지지 않는다.
 */
export const valueCheckPeriodMonths = [12, 24, 36] as const;

export const valueCheckTargetReasonMaxLength = 200;

export const valueCheckTarget = appSchema.table(
  "value_check_target",
  {
    valueCheckTargetId: bigint("value_check_target_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    // 운영자가 넣은 번호의 정규화된 열 자리다. 대조 키이지 식별자가 아니다.
    businessNumber: char("business_number", { length: 10 }).notNull(),
    // `core.supplier_party`의 번호지만 FK를 걸지 않는다(최근 본 업체·학습 맞춤 스위치와 같은 이유 — 수집이 쓰는 core 표의 잠금).
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    reason: text("reason").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
    addedByPrincipalId: bigint("added_by_principal_id", { mode: "bigint" }).notNull(),
    // 뺀 줄도 지우지 않는다. 비어 있으면 확인 중인 줄이고, 빼면 다음 성적 build부터 그 업체 줄이 빠진다.
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedByPrincipalId: bigint("removed_by_principal_id", { mode: "bigint" }),
    // 재생 기간(달 수)이다. 옛 줄은 지난 1년으로 읽는다.
    periodMonths: smallint("period_months").notNull().default(12),
  },
  (table) => [
    // 운영자 FK 둘이 같은 표를 가리켜 자동 이름이 해시로 나온다. 뒤 마이그레이션이 이름을 맞힐 수 있게 고정한다.
    foreignKey({
      name: "value_check_target_added_by_principal_fkey",
      columns: [table.addedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "value_check_target_removed_by_principal_fkey",
      columns: [table.removedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    // 같은 업체는 확인 중인 줄이 하나다. 둘이면 성적 build가 같은 업체를 두 번 계산하고 화면이 어느 줄의 상태인지 가르지 못한다.
    uniqueIndex("value_check_target_active_party_key")
      .on(table.supplierPartyId)
      .where(sql`${table.removedAt} is null`),
    index("value_check_target_added_idx").on(table.addedAt.desc()),
    check("value_check_target_business_number_digits", sql`${table.businessNumber} ~ '^[0-9]{10}$'`),
    check(
      "value_check_target_reason_present",
      sql`length(btrim(${table.reason})) between 1 and ${sql.raw(String(valueCheckTargetReasonMaxLength))}`,
    ),
    // 뺀 시각과 뺀 운영자는 함께 있거나 함께 없다.
    check(
      "value_check_target_removed_complete",
      sql`(${table.removedAt} is null) = (${table.removedByPrincipalId} is null)`,
    ),
    check("value_check_target_period_known", sql`${table.periodMonths} in (12, 24, 36)`),
    check(
      "value_check_target_removed_order",
      sql`${table.removedAt} is null or ${table.removedAt} >= ${table.addedAt}`,
    ),
  ],
);
