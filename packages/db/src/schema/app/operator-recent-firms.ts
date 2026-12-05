/**
 * @module 책임: 운영자가 넣을 공고에서 둘러보려고 고른 업체를 (운영자, 업체)마다 마지막으로 본 시각 하나로 소유한다(#251).
 *
 * 새로고침하거나 다른 기기에서 열어도 최근 칩이 남아야 해서 브라우저가 아니라 사용자 작성 상태로 둔다(AGENTS 1). 고를 때마다 시각만
 * 바뀌므로 이력 표가 아니다 — 언제 무엇을 봤는지의 기록은 이 도구가 답할 질문이 아니다.
 */
import { bigint, index, primaryKey, timestamp } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const operatorRecentFirm = appSchema.table(
  "operator_recent_firm",
  {
    principalId: bigint("principal_id", { mode: "bigint" })
      .notNull()
      .references(() => principal.principalId),
    // `core.supplier_party`의 번호지만 FK를 걸지 않는다. 화면 장부와 같은 이유다 — FK 마이그레이션이 수집이 쓰는 core 표에
    // 잠금을 잡고, 업체 존재는 고를 때 서버가 확인한다.
    supplierPartyId: bigint("supplier_party_id", { mode: "bigint" }).notNull(),
    viewedAt: timestamp("viewed_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "operator_recent_firm_pkey", columns: [table.principalId, table.supplierPartyId] }),
    // 칩은 운영자마다 늦게 본 것부터 열 개다.
    index("operator_recent_firm_principal_viewed_idx").on(table.principalId, table.viewedAt.desc()),
  ],
);
