/**
 * @module 책임: 운영자가 계정을 지역과 품목 자리에 넣고 뺀 기록을 소유한다(ADR 0152 결정 2).
 *
 * 한 줄은 계정 하나를 자리 하나에 넣은 일이고, 빼면 같은 줄에 뺀 때와 뺀 운영자를 적는다. 줄을 지우지 않으므로 지금 자리는 빼지 않은 줄이고 바꾼 기록은
 * 줄 전체다. 기간과 상태는 두지 않는다 — 값을 받는 때는 이용권(`account_pass`)만 정한다.
 *
 * 같은 자리에 계정이 여럿 들어가는 것은 막지 않는다. 기본은 계정 하나이고, 겹쳐 넣을지는 운영자가 이미 있는 계정을 보고 정한다(결정 3). 기간마다 한
 * 계정만 갖게 한 옛 표(`market_seat`)와 다른 점이다.
 *
 * 지역과 품목이 그 코드 체계의 값인지는 FK로 묶을 수 없다. 넣는 use case가 고를 수 있는 지역인지 먼저 확인한다(결정 4).
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

import { codeValue } from "../core/codes.js";
import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";
import { workspace } from "./workspaces.js";

export const accountSeat = appSchema.table(
  "account_seat",
  {
    accountSeatId: bigint("account_seat_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity({ name: "account_seat_id_seq" })
      .primaryKey(),
    workspaceId: bigint("workspace_id", { mode: "bigint" }).notNull(),
    // eaT 참가제한지역 code value다. 시군구로 나누는 시도는 시군구, 나누지 않는 시도는 그 시도의 `전체`다.
    regionCodeValueId: bigint("region_code_value_id", { mode: "bigint" }).notNull(),
    // 품목 원자 여덟(`eatbid:auction-item`) 가운데 하나다.
    itemCodeValueId: bigint("item_code_value_id", { mode: "bigint" }).notNull(),
    addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
    addedByPrincipalId: bigint("added_by_principal_id", { mode: "bigint" }).notNull(),
    removedAt: timestamp("removed_at", { withTimezone: true }),
    removedByPrincipalId: bigint("removed_by_principal_id", { mode: "bigint" }),
  },
  (table) => [
    foreignKey({
      name: "account_seat_workspace_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspace.workspaceId],
    }),
    foreignKey({
      name: "account_seat_region_code_value_fkey",
      columns: [table.regionCodeValueId],
      foreignColumns: [codeValue.codeValueId],
    }),
    foreignKey({
      name: "account_seat_item_code_value_fkey",
      columns: [table.itemCodeValueId],
      foreignColumns: [codeValue.codeValueId],
    }),
    foreignKey({
      name: "account_seat_added_by_fkey",
      columns: [table.addedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    foreignKey({
      name: "account_seat_removed_by_fkey",
      columns: [table.removedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    // 같은 계정을 같은 자리에 두 번 넣지 못한다. 지역이 앞이라 공고의 지역에 든 계정을 찾는 읽기도 이 색인을 쓴다.
    uniqueIndex("account_seat_current_key")
      .on(table.regionCodeValueId, table.itemCodeValueId, table.workspaceId)
      .where(sql`${table.removedAt} is null`),
    index("account_seat_workspace_idx").on(table.workspaceId, table.accountSeatId),
    check(
      "account_seat_removal_whole",
      sql`(${table.removedAt} is null) = (${table.removedByPrincipalId} is null)
        and (${table.removedAt} is null or ${table.removedAt} >= ${table.addedAt})`,
    ),
  ],
);
