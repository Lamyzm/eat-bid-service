/**
 * @module 책임: 워크스페이스 하나가 어느 업체에 학습 맞춤 값을 받는지, 누가 언제 켜고 껐는지(`app.learned_pick_enablement`)를 소유한다.
 *
 * 운영자가 고른 대상이라 사용자 작성 상태로 `app`에 둔다(AGENTS 1). 등록의 사업자번호 → 업체 대조를 복제하려는 것이
 * 아니다 — 읽을 때 서버가 그 연결이 여전히 이 업체를 가리키는지 다시 대조하고, 끊겼으면 물러선다(ADR 0076 결정 7).
 *
 * dataplane이 처음으로 `app`을 읽는 표이기도 하다. 값 계산은 켜진 업체만 하므로 그 한 표의 SELECT만 준다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

export const learnedPickEnablement = appSchema.table(
  "learned_pick_enablement",
  {
    learnedPickEnablementId: bigint("learned_pick_enablement_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity()
      .primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    // `core.supplier_party`의 번호지만 FK를 걸지 않는다. 최근 본 업체·화면 장부와 같은 이유다(수집이 쓰는 core 표의 잠금).
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    enabledAt: timestamp("enabled_at", { withTimezone: true }).notNull(),
    enabledByPrincipalId: bigint("enabled_by_principal_id", { mode: "bigint" }).notNull(),
    // 끈 줄도 지우지 않는다. 비어 있으면 켜진 줄이다.
    disabledAt: timestamp("disabled_at", { withTimezone: true }),
    disabledByPrincipalId: bigint("disabled_by_principal_id", { mode: "bigint" }),
  },
  (table) => [
    // 운영자 FK 둘이 같은 표를 가리켜 자동 이름이 해시로 나온다. 뒤 마이그레이션이 이름을 맞힐 수 있게 고정한다(`market_seat`과 같다).
    foreignKey({
      name: "learned_pick_enablement_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "learned_pick_enablement_enabled_by_principal_fkey",
      columns: [table.enabledByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "learned_pick_enablement_disabled_by_principal_fkey",
      columns: [table.disabledByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    /**
     * 워크스페이스마다 켜진 줄은 하나다. K2는 업체 하나의 한 장만 연구에서 검증됐고, 같은 집 사업장 둘에 각자 주면
     * 가까운 값끼리 서로 자리를 메운다(ADR 0071의 1.53배 → 1.01배 측정과 같은 이유, ADR 0076 결정 7).
     */
    uniqueIndex("learned_pick_enablement_active_key")
      .on(table.workspaceId)
      .where(sql`${table.disabledAt} is null`),
    // 끈 줄까지 포함한 이력을 워크스페이스마다 늦게 켠 것부터 읽는다.
    index("learned_pick_enablement_workspace_enabled_idx").on(table.workspaceId, table.enabledAt.desc()),
    // 끈 시각과 끈 운영자는 함께 있거나 함께 없다. 한쪽만 있으면 누가 껐는지 또는 언제 껐는지가 사라진다.
    check(
      "learned_pick_enablement_disabled_complete",
      sql`(${table.disabledAt} is null) = (${table.disabledByPrincipalId} is null)`,
    ),
    check(
      "learned_pick_enablement_disabled_order",
      sql`${table.disabledAt} is null or ${table.disabledAt} >= ${table.enabledAt}`,
    ),
  ],
);
