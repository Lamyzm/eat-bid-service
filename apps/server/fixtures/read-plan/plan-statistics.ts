/**
 * @module 책임: 운영 규모 통계(표 행 수, 열마다 서로 다른 값 수)를 사진으로 떠 JSON에 두고, 축소 합성 DB에 그 사진을 주입해
 * planner가 운영 규모로 계획을 세우게 한다(#375).
 *
 * PostgreSQL 16에는 통계를 직접 넣는 함수가 없다(`pg_restore_relation_stats`는 18부터). 그래서 지원되는 두 손잡이를 쓴다.
 * - 열: `ALTER TABLE … ALTER COLUMN … SET (n_distinct = …)`. ANALYZE가 표본 추정 대신 이 값을 적는다. 축소 자료에서 기관 8천 곳이
 *   행의 20%를 넘으면 ANALYZE가 "행 수에 비례"(음수)로 적어 운영 규모에서 기관이 수십만 곳인 것처럼 계산하므로 반드시 고정한다.
 * - 표: `pg_class.reltuples`. planner는 실제 page 수 × (reltuples / relpages)로 행 수를 셈하므로 relpages를 실제 page 수로 두고
 *   reltuples만 운영 값으로 바꾸면 행 수 추정이 운영과 같아진다.
 * page 수 자체는 실제(축소) 값이라 Seq Scan의 page 비용은 운영보다 작다. page 비용을 축소 비율만큼 키우는 보정도 시험했지만
 * 복원본과 판정이 더 멀어졌다(캐시가 줄어 색인 비용까지 커진다). 그래서 운영 설정 그대로 두고, 판정이 운영과 같은지는 로컬 운영
 * 복원본과 맞대 확인한다(`plan-report.ts`, docs/operations/read-plan-check.md).
 */
import type postgres from "postgres";

export interface ProductionStatistics {
  /** 언제 어디서 뜬 사진인가. 정언명령 7 — 통계도 출처가 있어야 다시 만들 수 있다. */
  readonly source: string;
  /** `schema.table` → 운영 행 수(분할 표는 자식마다). */
  readonly relations: Readonly<Record<string, number>>;
  /** `schema.table` → 열 → `pg_stats.n_distinct`(양수는 개수, 음수는 행 수 대비 비율). */
  readonly distinct: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /** 분할 부모의 자식 합산 통계(`pg_stats.inherited`). 부모를 거쳐 조인할 때 planner가 이것을 본다. */
  readonly distinctInherited: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

/** 지금 연결된 DB(운영 또는 그 복원본)에서 사진을 뜬다. 읽기만 한다. */
export async function captureStatistics(sql: ReturnType<typeof postgres>, source: string): Promise<ProductionStatistics> {
  const relations = await sql<{ relation: string; tuples: number }[]>`
    select n.nspname || '.' || c.relname as relation, greatest(c.reltuples, 0)::float8 as tuples
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and n.nspname in ('core', 'mart', 'app')
     order by 1`;
  const columns = await sql<{ relation: string; column: string; n_distinct: number; inherited: boolean }[]>`
    select schemaname || '.' || tablename as relation, attname as column, n_distinct::float8 as n_distinct, inherited
      from pg_stats
     where schemaname in ('core', 'mart', 'app')
     order by 1, 2`;
  const distinct: Record<string, Record<string, number>> = {};
  const distinctInherited: Record<string, Record<string, number>> = {};
  for (const row of columns) ((row.inherited ? distinctInherited : distinct)[row.relation] ??= {})[row.column] = Number(row.n_distinct);
  return {
    source,
    relations: Object.fromEntries(relations.map((row) => [row.relation, Math.round(Number(row.tuples))])),
    distinct,
    distinctInherited,
  };
}

function quoted(qualified: string): string {
  const [schema, table] = qualified.split(".");
  return `"${schema}"."${table}"`;
}

/**
 * 합성 자료를 채운 뒤 owner 연결로 부른다. 열 고정 → ANALYZE → 행 수 교체 순서다. 교체 뒤에는 ANALYZE를 다시 돌리지 않는다
 * (autovacuum도 표마다 끈다) — 돌리면 행 수가 축소 값으로 돌아간다.
 */
export async function applyStatistics(owner: ReturnType<typeof postgres>, statistics: ProductionStatistics): Promise<void> {
  const present = new Set((await owner<{ relation: string }[]>`
    select n.nspname || '.' || c.relname as relation
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and n.nspname in ('core', 'mart', 'app')`).map((row) => row.relation));
  const presentColumns = new Set((await owner<{ key: string }[]>`
    select table_schema || '.' || table_name || '.' || column_name as key
      from information_schema.columns where table_schema in ('core', 'mart', 'app')`).map((row) => row.key));
  for (const [relation, columns] of Object.entries(statistics.distinct)) {
    if (!present.has(relation)) continue;
    await owner.unsafe(`alter table ${quoted(relation)} set (autovacuum_enabled = false)`);
    for (const [column, value] of Object.entries(columns)) {
      // 0은 "고정 없음"이라 넣지 않는다. 운영에서 열이 비어 통계가 없으면 축소 자료의 추정을 쓴다.
      if (value === 0 || !presentColumns.has(`${relation}.${column}`)) continue;
      await owner.unsafe(`alter table ${quoted(relation)} alter column "${column}" set (n_distinct = ${value})`);
    }
  }
  for (const [relation, columns] of Object.entries(statistics.distinctInherited)) {
    for (const [column, value] of Object.entries(columns)) {
      if (value === 0 || !presentColumns.has(`${relation}.${column}`)) continue;
      await owner.unsafe(`alter table ${quoted(relation)} alter column "${column}" set (n_distinct_inherited = ${value})`);
    }
  }
  await owner.unsafe("analyze");
  for (const [relation, tuples] of Object.entries(statistics.relations)) {
    if (!present.has(relation) || tuples === 0) continue;
    const [schema, table] = relation.split(".");
    // 표와 그 표의 색인 모두 같은 행 수로 둔다. 색인 비용도 색인의 reltuples로 셈한다.
    await owner`
      update pg_class c set reltuples = ${tuples}, relpages = greatest(pg_relation_size(c.oid) / current_setting('block_size')::int, 1)
       where c.oid = ${`${schema}.${table}`}::regclass
          or c.oid in (select indexrelid from pg_index where indrelid = ${`${schema}.${table}`}::regclass)`;
  }
}

