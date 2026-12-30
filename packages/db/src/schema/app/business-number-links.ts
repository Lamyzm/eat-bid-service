/**
 * @module 책임: 사업자번호가 어느 계정의 묶음에 드는지 운영자가 정한 기록(`app.business_number_link`)을 소유한다(ADR 0148 결정 4).
 *
 * 값을 받을 자격은 이 기록으로 달라지지 않는다. 한 공고에서 어느 번호들과 다른 값을 받을지만 정한다. 등록 유일성은 계정 안에서만 걸리므로(ADR 0032 §7) 다른 쪽 등록을 지우면 다시 등록할 수 있다. 그래서 등록은 그대로 두고
 * 결정만 따로 쌓는다(ADR 0089 결정 3). 지금 결정은 번호마다 취소되지 않은 가장 나중 줄이다 — 연결 바꾸기는 새 줄이고,
 * 취소는 가장 나중 줄에 취소 시각을 채울 뿐이라 그 앞 결정이 저절로 다시 지금 결정이 된다.
 */
import { sql } from "drizzle-orm";
import { bigint, char, check, foreignKey, index, text, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

export const businessNumberLink = appSchema.table(
  "business_number_link",
  {
    businessNumberLinkId: bigint("business_number_link_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    // 등록과 같은 정규화 10자리다. 대조 키이지 식별자가 아니므로 PK·FK·URL 값이 되지 않는다(AGENTS 2).
    businessNumber: char("business_number", { length: 10 }).notNull(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull(),
    decidedByPrincipalId: bigint("decided_by_principal_id", { mode: "bigint" }).notNull(),
    // `link`는 처음 정하기, `relink`는 정해진 것을 다른 계정으로 옮기기다. 이력에서 둘을 가려 읽는다.
    cause: text("cause").notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancelledByPrincipalId: bigint("cancelled_by_principal_id", { mode: "bigint" }),
  },
  (table) => [
    // 운영자 FK 둘이 같은 표를 가리켜 자동 이름이 해시로 나온다. 뒤 마이그레이션이 이름을 맞힐 수 있게 고정한다.
    foreignKey({
      name: "business_number_link_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "business_number_link_decided_by_principal_fkey",
      columns: [table.decidedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "business_number_link_cancelled_by_principal_fkey",
      columns: [table.cancelledByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    // 번호마다 가장 나중 줄을 찾는 조회(지금 결정·취소할 줄)가 이 앞머리를 쓴다.
    index("business_number_link_number_idx").on(table.businessNumber, table.businessNumberLinkId.desc()),
    check("business_number_link_number_digits", sql`${table.businessNumber} ~ '^[0-9]{10}$'`),
    check("business_number_link_cause", sql`${table.cause} in ('link', 'relink')`),
    // 취소 시각과 취소한 운영자는 함께 있거나 함께 없다. 한쪽만 있으면 누가 또는 언제 물렀는지가 사라진다.
    check(
      "business_number_link_cancelled_complete",
      sql`(${table.cancelledAt} is null) = (${table.cancelledByPrincipalId} is null)`,
    ),
    check(
      "business_number_link_cancelled_order",
      sql`${table.cancelledAt} is null or ${table.cancelledAt} >= ${table.decidedAt}`,
    ),
  ],
);
