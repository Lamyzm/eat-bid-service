/**
 * @module 책임: 서버 reader가 실제로 보내는 SELECT를 driver 수준에서 가로채고, 같은 문장·같은 인자로 운영 planner 설정 아래
 * `EXPLAIN (FORMAT JSON)`을 떠 돌려준다(#375).
 *
 * SQL을 시험이 따로 적지 않는 이유: reader의 Drizzle 조립이 바뀌면 시험 사본은 그대로 통과한다. driver가 받은 문장을 그대로
 * 재므로 "운영에 나가는 SQL"과 "검사한 SQL"이 같다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { createUnitOfWork, type UnitOfWork } from "../../src/platform/database/unit-of-work";
import type { PlanCatalog, PlanNode } from "./plan-findings";

export interface CapturedStatement {
  readonly text: string;
  readonly parameters: readonly unknown[];
}

const repositoryRoot = resolve(import.meta.dir, "../../../..");

/**
 * planner가 비용을 셈하는 설정 중 운영 postgres에 준 값이다. 이 값이 다르면 같은 통계에서도 계획이 달라진다(work_mem이
 * 작으면 hash 대신 sort, effective_cache_size가 작으면 색인 대신 Seq Scan). 운영 manifest에서 읽어 사본이 어긋나지 않게 한다.
 */
const plannerSettingNames = ["effective_cache_size", "work_mem", "random_page_cost", "seq_page_cost"] as const;

export function productionPlannerSettings(manifest = readFileSync(resolve(repositoryRoot, "infra/base/app.yaml"), "utf8")): ReadonlyMap<string, string> {
  const settings = new Map<string, string>();
  for (const match of manifest.matchAll(/^\s*-\s*([a-z_]+)=(\S+)\s*$/gm)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined && (plannerSettingNames as readonly string[]).includes(name)) settings.set(name, value);
  }
  // 운영 설정이 다른 manifest(예: CloudNativePG Cluster)로 옮겨 가면 여기서 조용히 기본값으로 재지 않고 멈춘다.
  for (const required of ["effective_cache_size", "work_mem"]) {
    if (!settings.has(required)) throw new Error(`운영 postgres 설정 ${required}을 infra/base/app.yaml에서 찾지 못했다 — 설정이 옮겨 갔으면 이 읽기를 고친다`);
  }
  return settings;
}

function isReadStatement(text: string): boolean {
  // driver가 스스로 보내는 형 조회(`pg_catalog.pg_type`)는 reader 질의가 아니다.
  return /^\s*(\(?\s*select|with)\b/i.test(text) && !/\bpg_catalog\.pg_type\b/.test(text);
}

export interface PlanCapture {
  /** reader에 넘길 Drizzle handle이다. 이것으로 보낸 SELECT가 모두 기록된다. */
  readonly database: ReturnType<typeof drizzle>;
  readonly unitOfWork: UnitOfWork;
  /** 지금까지 기록한 문장을 돌려주고 비운다. */
  take(): readonly CapturedStatement[];
  explain(statement: CapturedStatement): Promise<PlanNode>;
  /** 분할 부모와 색인 첫 열을 카탈로그에서 읽는다. */
  catalog(): Promise<PlanCatalog>;
  close(): Promise<void>;
}

export function createPlanCapture(databaseUrl: string, settings: ReadonlyMap<string, string>): PlanCapture {
  let captured: CapturedStatement[] = [];
  const connection = Object.fromEntries(settings);
  const client = postgres(databaseUrl, {
    max: 1,
    onnotice: () => undefined,
    connection,
    debug: (_connection, text, parameters) => {
      if (isReadStatement(text)) captured.push({ text, parameters: [...parameters] });
    },
  });
  // EXPLAIN은 기록하지 않는 별도 연결로 뜬다. 같은 연결이면 EXPLAIN 자신이 다시 기록된다.
  const explainer = postgres(databaseUrl, { max: 1, onnotice: () => undefined, connection });
  const database = drizzle({ client });
  return {
    database,
    unitOfWork: createUnitOfWork({ transaction: (work) => database.transaction(work) }),
    take() {
      const taken = captured;
      captured = [];
      return taken;
    },
    async explain(statement) {
      const rows = await explainer.unsafe(`explain (format json, verbose) ${statement.text}`, statement.parameters as never[]);
      const plan = (rows[0] as unknown as { "QUERY PLAN": readonly { Plan: PlanNode }[] } | undefined)?.["QUERY PLAN"]?.[0]?.Plan;
      if (plan === undefined) throw new Error(`EXPLAIN이 계획을 돌려주지 않았다: ${statement.text.slice(0, 120)}`);
      return plan;
    },
    async catalog() {
      const parents = await explainer<{ child: string; parent: string }[]>`
        select cn.nspname || '.' || c.relname as child, pn.nspname || '.' || p.relname as parent
          from pg_inherits i
          join pg_class c on c.oid = i.inhrelid join pg_namespace cn on cn.oid = c.relnamespace
          join pg_class p on p.oid = i.inhparent join pg_namespace pn on pn.oid = p.relnamespace`;
      const leading = await explainer<{ index_name: string; column_name: string | null }[]>`
        select ic.relname as index_name, a.attname as column_name
          from pg_index x
          join pg_class ic on ic.oid = x.indexrelid
          join pg_namespace n on n.oid = ic.relnamespace
          left join pg_attribute a on a.attrelid = x.indrelid and a.attnum = x.indkey[0] and x.indkey[0] <> 0
         where n.nspname in ('core', 'mart', 'app', 'ingest')`;
      const parentMap = new Map(parents.map((row) => [row.child, row.parent]));
      const leadingMap = new Map(leading.map((row) => [row.index_name, row.column_name]));
      return {
        parentOf: (qualified: string) => parentMap.get(qualified) ?? qualified,
        leadingColumnOf: (indexName: string) => leadingMap.get(indexName) ?? null,
      };
    },
    async close() {
      await Promise.all([client.end(), explainer.end()]);
    },
  };
}
