/**
 * @module 책임: 운영자가 영업할 업체에 남기는 `영업 안 함` 변경 이력과, 한 배포 동안 남겨 두는 옛 전화번호 표를 소유한다(ADR 0094 결정 2·3,
 * admin-ia spec §3, #712).
 *
 * 왜 업체는 FK가 없는가: 업체(`core.supplier_party`)는 원천 해석이 소유하는 표다. `app` 표는 core를 번호로만 가리킨다 — core에 FK를 걸면
 * 생성 때 참조 표를 잠가, 백필 투영이 core를 오래 쥐는 동안 배포가 막힌다(operator_note와 같은 이유).
 *
 * 전화번호는 운영자 화면에만 보인다. 텔레그램·로그·고객 화면·공개 API에 싣지 않는다(admin-area §9.2).
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, foreignKey, index, text, timestamp, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

/** 켤 때 적는 사유의 글자 수 상한이다. 계약(`operatorFirmDeclineReasonSchema`)과 같은 값이다. */
export const SALES_DECLINE_REASON_MAX_LENGTH = 200;

/**
 * 업체 `영업 안 함`의 변경 이력이다. 업체마다 가장 큰 번호 줄이 지금 값이다(ADR 0065처럼 순서는 시각이 아니라 번호). 고치지 않는다 — 켜고 끈
 * 기록이 그대로 판 아래 이력이다. 업체의 사실이라 그 업체가 고객이 되었다 끝나도 남는다.
 */
export const salesDeclineChange = appSchema.table(
  "sales_decline_change",
  {
    salesDeclineChangeId: bigint("sales_decline_change_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    declined: boolean("declined").notNull(),
    // 켤 때만 있다. 끌 때 사유를 받으면 켠 사유와 섞여 읽힌다.
    reason: text("reason"),
    changedByPrincipalId: bigint("changed_by_principal_id", { mode: "bigint" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "sales_decline_change_changed_by_fkey",
      columns: [table.changedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    // 지금 값은 업체마다 가장 큰 번호 줄이다.
    index("sales_decline_change_supplier_party_idx").on(table.supplierPartyId, table.salesDeclineChangeId),
    check(
      "sales_decline_change_reason_when_declined",
      sql`(${table.declined} and ${table.reason} is not null and char_length(btrim(${table.reason})) between 1 and 200) or (not ${table.declined} and ${table.reason} is null)`,
    ),
  ],
);

/**
 * 번호를 업체마다 하나만 두던 옛 표다. 번호의 권위는 `operator_firm_phone_source`로 옮겼다(ADR 0160). 배포가 겹치는 동안 옛 서버가 읽고 쓰므로
 * 한 배포만 남긴다. 새 서버는 이 표를 읽지 않고, 번호를 지울 때만 여기서도 지운다. 다음 마이그레이션이 그사이 적힌 번호를 옮기고 이 표를 지운다.
 */
export const operatorFirmPhone = appSchema.table(
  "operator_firm_phone",
  {
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).primaryKey(),
    phoneNumber: text("phone_number").notNull(),
    // 번호를 어디서 얻었는지다. 상대가 물으면 답해야 해서 번호와 함께 남긴다. 이 열이 생기기 전에 적은 번호는 null이다(모름).
    source: varchar("source", { length: 24 }),
    // 고를 것이 없을 때만 직접 적은 글이다.
    sourceText: text("source_text"),
    // 그 번호가 맞는 것을 마지막으로 확인한 날(KST)이다. 번호를 저장할 때마다 새로 적는다. 이 열이 생기기 전에 적은 번호는 null이다.
    confirmedOn: date("confirmed_on", { mode: "string" }),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
    updatedByPrincipalId: bigint("updated_by_principal_id", { mode: "bigint" }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "operator_firm_phone_updated_by_principal_fkey",
      columns: [table.updatedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    check("operator_firm_phone_present", sql`length(btrim(${table.phoneNumber})) > 0`),
    check("operator_firm_phone_source_known", sql`${table.source} in ('procurement-registry', 'naver-map', 'kakao-map', 'website', 'web-search', 'other')`),
    // 비교식만 두면 `source`가 null일 때 식이 null이 되어 글만 있는 줄이 통과한다.
    check(
      "operator_firm_phone_source_text_when_other",
      sql`case when ${table.source} = 'other' then ${table.sourceText} is not null and char_length(btrim(${table.sourceText})) between 1 and 40
        else ${table.sourceText} is null end`,
    ),
  ],
);
