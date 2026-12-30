/**
 * @module 책임: 계정 하나가 어느 업체에 학습 값을 받는지 운영자가 명시로 정한 기록(`app.learned_pick_designation`)을 소유한다.
 *
 * 학습 업체는 켜고 끄는 문이 아니라 값 모양이다(ADR 0089 결정 4). 기록이 없는 계정은 그 계정이 값을 받는 첫 등록 사업장이
 * 학습 업체이므로, 이 표에는 운영자가 그 기본과 다르게 정한 것만 남는다. 줄을 지우지 않는다 — 바꾸면 앞 줄을 닫고 새 줄을 쓴다.
 * 업체 번호에는 FK를 걸지 않는다(수집이 쓰는 core 표의 잠금, 옛 스위치 표와 같은 이유).
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { businessNumberLink } from "./business-number-links.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

export const learnedPickDesignation = appSchema.table(
  "learned_pick_designation",
  {
    learnedPickDesignationId: bigint("learned_pick_designation_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    designatedAt: timestamp("designated_at", { withTimezone: true }).notNull(),
    designatedByPrincipalId: bigint("designated_by_principal_id", { mode: "bigint" }).notNull(),
    /**
     * 줄이 생긴 까닭이다. `operator`는 운영자 지정, `switch-migration`은 옛 학습 맞춤 스위치를 옮긴 줄(ADR 0089 결정 8),
     * `link-cancelled`는 연결 계정 결정을 무르면서 그 결정이 닫은 지정을 되살린 줄이다. 연결 결정이 지정을 건드리지 않게 된 #1545부터는 새로
     * 생기지 않는다.
     */
    cause: text("cause").notNull(),
    // 비어 있으면 지금 지정이다.
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedByPrincipalId: bigint("ended_by_principal_id", { mode: "bigint" }),
    // 연결 계정이 다른 계정으로 정해져 닫혔던 줄이면 그 결정이다. #1545부터는 새로 채우지 않는다.
    endedByBusinessNumberLinkId: bigint("ended_by_business_number_link_id", { mode: "bigint" }),
  },
  (table) => [
    foreignKey({
      name: "learned_pick_designation_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "learned_pick_designation_designated_by_principal_fkey",
      columns: [table.designatedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "learned_pick_designation_ended_by_principal_fkey",
      columns: [table.endedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "learned_pick_designation_ended_by_link_fkey",
      columns: [table.endedByBusinessNumberLinkId],
      foreignColumns: [businessNumberLink.businessNumberLinkId],
    }),
    /**
     * 계정마다 지금 지정은 하나다. 학습 값은 업체 하나의 한 장만 검증됐고, 같은 집 사업장 둘에 각자 주면 가까운 값끼리 서로
     * 자리를 메운다(ADR 0089 결정 4, 사용자 결정 A).
     */
    uniqueIndex("learned_pick_designation_current_key")
      .on(table.workspaceId)
      .where(sql`${table.endedAt} is null`),
    index("learned_pick_designation_workspace_idx").on(table.workspaceId, table.learnedPickDesignationId.desc()),
    check(
      "learned_pick_designation_cause",
      sql`${table.cause} in ('operator', 'switch-migration', 'link-cancelled')`,
    ),
    check(
      "learned_pick_designation_ended_complete",
      sql`(${table.endedAt} is null) = (${table.endedByPrincipalId} is null)`,
    ),
    check(
      "learned_pick_designation_ended_order",
      sql`${table.endedAt} is null or ${table.endedAt} >= ${table.designatedAt}`,
    ),
    check(
      "learned_pick_designation_ended_by_link_closed",
      sql`${table.endedByBusinessNumberLinkId} is null or ${table.endedAt} is not null`,
    ),
  ],
);
