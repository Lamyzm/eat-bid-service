/**
 * @module 책임: 업체가 로그인 없이 여는 투찰 기록 링크를 소유한다(ADR 0163).
 *
 * 왜 링크 값을 원문으로 두는가: 운영자가 같은 링크를 다시 복사하고 기간을 늘려야 한다. 링크가 여는 것은 같은 DB에 있는 공개 개찰 결과의
 * 요약이라, 이 표를 읽을 수 있는 사람에게 해시가 막아 주는 것이 없다. 수집기와 대시보드 역할에는 이 표를 열지 않는다.
 *
 * 왜 업체는 FK가 없는가: 업체(`core.supplier_party`)는 원천 해석이 소유하는 표다. `app` 표는 core를 번호로만 가리킨다(operator_note와 같은 이유).
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

/**
 * 업체마다 끄지 않은 링크는 하나다. 만료된 링크도 같은 값으로 늘리므로 그 줄이 그대로 쓰인다. 끄면 줄을 남기고, 다시 만들면 새 값이 생긴다 —
 * 끈 링크가 되살아나지 않게 하는 벽이 이 부분 유일 색인이다.
 */
export const firmRecordLink = appSchema.table(
  "firm_record_link",
  {
    firmRecordLinkId: bigint("firm_record_link_id", { mode: "bigint" }).generatedAlwaysAsIdentity().primaryKey(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    token: text("token").notNull().unique("firm_record_link_token_key"),
    // 이 시각부터 열리지 않는다.
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    createdByPrincipalId: bigint("created_by_principal_id", { mode: "bigint" }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    revokedByPrincipalId: bigint("revoked_by_principal_id", { mode: "bigint" }),
  },
  (table) => [
    foreignKey({
      name: "firm_record_link_created_by_fkey",
      columns: [table.createdByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "firm_record_link_revoked_by_fkey",
      columns: [table.revokedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    uniqueIndex("firm_record_link_live_key").on(table.supplierPartyId).where(sql`${table.revokedAt} is null`),
    // 계약의 링크 값과 같은 꼴이다(`packages/contracts`의 firm-record-token). 짧거나 짐작하기 쉬운 값이 손으로 들어오지 못하게 한다.
    check("firm_record_link_token_shape", sql`${table.token} ~ '^[a-km-np-z2-9]{26}$'`),
    check("firm_record_link_expires_after_created", sql`${table.expiresAt} > ${table.createdAt}`),
    check("firm_record_link_revoked_by_someone", sql`(${table.revokedAt} is null) = (${table.revokedByPrincipalId} is null)`),
  ],
);
