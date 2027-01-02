/**
 * @module 책임: 업체 전화번호를 출처마다 한 칸씩 두고, 전화에 쓸 번호와 지운 칸을 표시하는 표를 소유한다(ADR 0160).
 *
 * 왜 업체는 FK가 없는가: 업체(`core.supplier_party`)는 원천 해석이 소유하는 표다. `app` 표는 core를 번호로만 가리킨다(operator_note와 같은 이유).
 *
 * 운영자 화면에만 보인다. 텔레그램, 로그, 고객 화면, 공개 API에 싣지 않는다(admin-area §9.2).
 */
import { sql, type SQLWrapper } from "drizzle-orm";
import { bigint, check, date, foreignKey, primaryKey, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

/** 통화가 건 칸(`operator_call.phone_source`)도 같은 목록을 쓴다. 출처를 더할 때는 계약의 목록과 함께 고친다. */
export const firmPhoneSourceKnown = (column: SQLWrapper) =>
  sql`${column} in ('procurement-registry', 'food-sales-permit', 'bizno', 'naver-map', 'kakao-map', 'website', 'web-search', 'other')`;

/**
 * 업체와 출처마다 한 줄이다. 지금 값만 둔다 — 번호를 바꾼 이력은 개인정보만 늘린다.
 *
 * 번호를 지운 칸은 번호 없이 까닭만 남긴다. 줄까지 지우면 서버가 가져온 번호가 그 칸에 다시 들어간다. 서버는 줄이 없는 칸에만 쓴다.
 */
export const operatorFirmPhoneSource = appSchema.table(
  "operator_firm_phone_source",
  {
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    source: varchar("source", { length: 24 }).notNull(),
    // 고를 것이 없을 때만 직접 적은 글이다.
    sourceText: text("source_text"),
    phoneNumber: text("phone_number"),
    clearedReason: varchar("cleared_reason", { length: 16 }),
    // 그 번호가 맞는 것을 마지막으로 확인한 날(KST)이다. 번호를 저장할 때마다 새로 적는다.
    confirmedOn: date("confirmed_on", { mode: "string" }),
    // 전화에 쓸 번호로 고른 시각이다. 고르지 않은 번호는 null이다.
    chosenAt: timestamp("chosen_at", { withTimezone: true }),
    // 서버가 가져온 번호는 null이다.
    savedByPrincipalId: bigint("saved_by_principal_id", { mode: "bigint" }),
    // 번호가 바뀌거나 지워진 시각이다. 같은 번호를 다시 저장하면 그대로다. 통화 결과가 시작할 때 있던 번호인지를 이 시각으로 정한다(ADR 0158).
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "operator_firm_phone_source_pkey", columns: [table.supplierPartyId, table.source] }),
    foreignKey({
      name: "operator_firm_phone_source_saved_by_fkey",
      columns: [table.savedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    uniqueIndex("operator_firm_phone_source_chosen_key").on(table.supplierPartyId).where(sql`${table.chosenAt} is not null`),
    check("operator_firm_phone_source_known", firmPhoneSourceKnown(table.source)),
    // 비교식만 두면 글이 null일 때 식이 null이 되어 글 없는 `other`가 통과한다.
    check(
      "operator_firm_phone_source_text_when_other",
      sql`case when ${table.source} = 'other' then ${table.sourceText} is not null and char_length(btrim(${table.sourceText})) between 1 and 40
        else ${table.sourceText} is null end`,
    ),
    check("operator_firm_phone_source_number_present", sql`${table.phoneNumber} is null or length(btrim(${table.phoneNumber})) > 0`),
    check("operator_firm_phone_source_cleared_reason_known", sql`${table.clearedReason} in ('wrong-number', 'refused', 'removed')`),
    check("operator_firm_phone_source_reason_when_cleared", sql`(${table.phoneNumber} is null) = (${table.clearedReason} is not null)`),
    check("operator_firm_phone_source_chosen_has_number", sql`${table.chosenAt} is null or ${table.phoneNumber} is not null`),
  ],
);
