/**
 * @module 책임: 감시 회차가 느린 질의를 창 단위로 판정하려고 질의마다 직전 누적값과 판정을 남기는 `monitoring.statement_watch`를 소유한다.
 *
 * 왜 표가 필요한가: `pg_stat_statements`는 서버가 켜진 뒤 누적값만 준다. 누적 평균으로 판정하면 한 번 느렸던
 * 질의는 고친 뒤에도 오래 느린 것으로 남고, 통계를 지우면(reset) 패널의 장기 기록이 사라진다. 그래서 회차마다
 * 직전 누적값과 비교해 "이번 15분" 평균을 얻는다(#346). 덮어쓰는 기준값이라 질의당 한 행이며 이력은 쌓지 않는다.
 *
 * 왜 판정(`slow`)도 남기는가: 화면 하나가 한 시간에 한 번 불리면 대부분의 창에서 호출이 0이다. 그때 "느리지 않음"으로
 * 보면 위반이 열렸다 닫혔다를 되풀이하며 해소 알림이 거짓말을 한다. 호출이 없던 창은 직전 판정을 잇는다.
 *
 * 왜 `called_at`이 따로 있는가: 질의 글을 고쳐 배포하면 queryid가 바뀌어 옛 질의는 다시 불리지 않는다. 판정을
 * 무한히 이으면 고친 질의의 위반이 영원히 열려 60분마다 울린다. 마지막으로 호출이 있던 회차 시각을 남겨 그 뒤
 * 오래(24시간) 불리지 않은 질의는 판정을 잇지 않는다. `observed_at`은 회차마다 바뀌므로 이 구분을 못 한다.
 */
import { sql } from "drizzle-orm";
import { bigint, boolean, check, doublePrecision, primaryKey, timestamp } from "drizzle-orm/pg-core";
import { monitoringSchema } from "../namespaces.js";

export const monitoringStatementWatch = monitoringSchema.table(
  "statement_watch",
  {
    // `pg_stat_statements`의 항목 키 가운데 database를 뺀 둘이다(이 DB 하나만 본다). 역할은 이름이 아니라 oid로
    // 잡는다 — 이름은 정체성이 아니다(AGENTS 2). oid는 덤프 복원 뒤 바뀔 수 있고, 그러면 기준값이 없는 새 질의로
    // 보여 첫 창이 누적 전체가 된다. 그 한 번의 과대 평가는 받아들인다.
    roleOid: bigint("role_oid", { mode: "bigint" }).notNull(),
    queryId: bigint("query_id", { mode: "bigint" }).notNull(),
    calls: bigint("calls", { mode: "bigint" }).notNull(),
    totalExecMs: doublePrecision("total_exec_ms").notNull(),
    slow: boolean("slow").notNull(),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    calledAt: timestamp("called_at", { withTimezone: true }).notNull(),
  },
  (table) => [
    primaryKey({ name: "monitoring_statement_watch_pkey", columns: [table.roleOid, table.queryId] }),
    check(
      "monitoring_statement_watch_counts_nonnegative",
      sql`${table.calls} >= 0 and ${table.totalExecMs} >= 0`,
    ),
  ],
);
