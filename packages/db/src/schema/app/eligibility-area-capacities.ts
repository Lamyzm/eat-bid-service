/**
 * @module 책임: 운영자가 eaT 참가제한지역마다 정한 받을 고객 사업장 수를 바꿀 때마다 한 줄씩 더하는 기록으로 소유한다(ADR 0146 결정 6).
 *
 * 지금 값은 그 지역의 가장 나중 줄이고, 줄이 없으면 서버의 기본값이다. 이 수는 이용권 발급도 등록도 막지 않는다. 계정을 켜기 전에 운영자가 보는 수다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, foreignKey, index, integer, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const eligibilityAreaCapacityChange = appSchema.table(
  "eligibility_area_capacity_change",
  {
    eligibilityAreaCapacityChangeId: bigint("eligibility_area_capacity_change_id", { mode: "bigint" })
      .generatedAlwaysAsIdentity({ name: "eligibility_area_capacity_change_id_seq" })
      .primaryKey(),
    // `eat:eligibility-area` 체계의 code value 번호다. core를 가리키는 FK는 두지 않는다 — 백필 투영이 잡는 잠금과 부딪힌다. 체계 확인은 쓰는
    // 문장이 같은 자리에서 한다.
    eligibilityAreaCodeValueId: bigint("eligibility_area_code_value_id", { mode: "bigint" }).notNull(),
    capacity: integer("capacity").notNull(),
    changedByPrincipalId: bigint("changed_by_principal_id", { mode: "bigint" }).notNull(),
    changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    foreignKey({
      name: "eligibility_area_capacity_change_changed_by_fkey",
      columns: [table.changedByPrincipalId],
      foreignColumns: [principal.principalId],
    }),
    index("eligibility_area_capacity_change_area_idx").on(table.eligibilityAreaCodeValueId, table.eligibilityAreaCapacityChangeId),
    // 위쪽 끝은 계약의 `maxAreaCapacity`와 같다.
    check("eligibility_area_capacity_change_capacity_range", sql`${table.capacity} between 1 and 50`),
  ],
);
