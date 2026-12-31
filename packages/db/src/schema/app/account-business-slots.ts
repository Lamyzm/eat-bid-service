/**
 * @module 책임: 운영자가 계정마다 정한 사업장 칸 수를 바꿀 때마다 한 줄씩 더하는 기록으로 소유한다(ADR 0146 결정 1).
 *
 * 지금 값은 그 계정의 가장 나중 줄이고, 줄이 없으면 정한 적이 없는 계정이다. 지금 값을 다른 열에 또 두지 않는다 — 둘이 갈리면 어느 쪽이 맞는지
 * 말할 수 없다. 칸 수는 등록도 값도 막지 않는다. 등록된 사업장이 칸 수보다 많으면 `operator_event`가 운영자에게 알린다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

export const accountBusinessSlotChange = appSchema.table(
  "account_business_slot_change",
  {
    // 번호가 큰 줄이 나중이다. 계정 행을 잠근 채 쓰므로 한 계정 안에서 번호 순서가 저장된 순서와 같다.
    accountBusinessSlotChangeId: bigint("account_business_slot_change_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity({ name: "account_business_slot_change_id_seq" })
      .primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    slots: integer("slots").notNull(),
    // 배포가 채우는 줄이 없으므로 늘 사람이 정한 값이다.
    changedByPrincipalId: bigint("changed_by_principal_id", { mode: "bigint" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "account_business_slot_change_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "account_business_slot_change_changed_by_fkey",
      columns: [table.changedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    index("account_business_slot_change_workspace_idx").on(table.workspaceId, table.accountBusinessSlotChangeId),
    // 위쪽 끝은 한 계정이 등록할 수 있는 사업장 수(`maxRegisteredBusinesses`)와 같다.
    check("account_business_slot_change_slots_range", sql`${table.slots} between 1 and 50`),
  ],
);
