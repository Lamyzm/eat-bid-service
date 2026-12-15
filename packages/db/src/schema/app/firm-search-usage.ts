/**
 * @module 책임: 고객 업체 이름 검색의 계정(principal)별 KST 하루 횟수(`app.firm_search_usage`)를 소유한다(#936, ADR 0099 결정 6).
 *
 * 다른 업체의 이력을 이름으로 찾게 열면 이름을 바꿔 가며 업체 목록 전체를 긁을 수 있다. 그래서 계정마다 하루 새 검색 횟수에 상한을 둔다.
 * 한도 판정은 이 한 줄의 원자적 증가(`insert … on conflict do update … where count < 상한`)로 하므로 동시 요청이 상한을 넘기지 못한다.
 * 무엇을 찾았는지는 담지 않는다 — 검색어 기록은 보관 기간·열람 경계를 먼저 정해야 하는 다른 일이다.
 */
import { sql } from "drizzle-orm";
import { bigint, check, date, integer, primaryKey } from "drizzle-orm/pg-core";

import { appSchema } from "../namespaces.js";
import { principal } from "./principals.js";

export const firmSearchUsage = appSchema.table(
  "firm_search_usage",
  {
    principalId: bigint("principal_id", { mode: "bigint" })
      .notNull()
      .references(() => principal.principalId),
    // 한도가 다시 열리는 경계는 KST 0시다. 서버가 주입된 시계의 KST 날짜를 넣는다(AGENTS 15).
    dayKst: date("day_kst", { mode: "string" }).notNull(),
    count: integer("count").notNull(),
  },
  (table) => [
    primaryKey({ name: "firm_search_usage_pkey", columns: [table.principalId, table.dayKst] }),
    check("firm_search_usage_count_positive", sql`${table.count} >= 1`),
  ],
);
