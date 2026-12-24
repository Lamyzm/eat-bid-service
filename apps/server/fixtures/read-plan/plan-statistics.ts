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

/** API가 읽는 ingest 표다(ADR 0092·0139). 나머지 ingest 표는 화면 조회가 읽지 않아 사진에 넣지 않는다. */
const ledgerRelations = ["ingest.run", "ingest.publication", "ingest.publication_record"];

/** 지금 연결된 DB(운영 또는 그 복원본)에서 사진을 뜬다. 읽기만 한다. */
export async function captureStatistics(sql: ReturnType<typeof postgres>, source: string): Promise<ProductionStatistics> {
  const relations = await sql<{ relation: string; tuples: number }[]>`
    select n.nspname || '.' || c.relname as relation, greatest(c.reltuples, 0)::float8 as tuples
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('core', 'mart', 'app') or n.nspname || '.' || c.relname in ${sql(ledgerRelations)})
     order by 1`;
  const columns = await sql<{ relation: string; column: string; n_distinct: number; inherited: boolean }[]>`
    select schemaname || '.' || tablename as relation, attname as column, n_distinct::float8 as n_distinct, inherited
      from pg_stats
     where schemaname in ('core', 'mart', 'app') or schemaname || '.' || tablename in ${sql(ledgerRelations)}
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

/**
 * 발행 원장의 운영 행 수는 사진에 없다. 사진을 뜬 때에는 API가 ingest를 읽지 않아 core·mart·app만 떴다. 개정본 하나는 자기를 실은 발행의
 * 구성원이 하나 이상 있으므로 개정본 수를 하한으로 쓴다. 다음에 사진을 뜨면 `captureStatistics`가 이 표도 적으므로 이 값은 쓰이지 않는다.
 */
function withPublicationLedger(statistics: ProductionStatistics): Readonly<Record<string, number>> {
  const revisions = statistics.relations["core.auction_revision"];
  return revisions === undefined ? statistics.relations : { "ingest.publication_record": revisions, ...statistics.relations };
}

function quoted(qualified: string): string {
  const [schema, table] = qualified.split(".");
  return `"${schema}"."${table}"`;
}

/** PostgreSQL이 허용하는 열 통계 목표의 상한이다. ANALYZE 표본은 300 × 목표 = 300만 행까지 커진다. */
const wholeTableStatisticsTarget = 10_000;
const wholeTableSampleRows = 300 * wholeTableStatisticsTarget;

/**
 * ANALYZE가 표본으로 표 전체를 읽게 한다(#1199). ANALYZE는 300 × (그 표 열들의 통계 목표 중 최대) 행을 무작위로 뽑는다. 기본 목표
 * 100이면 3만 행이라 그보다 큰 합성 표(개정본 3.9만, 2026 투찰 분할 47만)는 돌릴 때마다 다른 행을 뽑는다. 그러면 MCV와 히스토그램이
 * 바뀌어, 줄의 0.1%뿐인 가장 바쁜 업체의 예상 행이 크게 흔들린다. 같은 자료에서 ANALYZE만 다시 돌려도 정렬 예상이 4.3만~8.6만 행으로
 * 움직였고, CI에서는 12만 행이 나와 large-sort 문턱을 넘었다.
 *
 * 표본보다 큰 표마다 값이 기본 목표 이하 가짓수인 열(통화·역할 같은) 하나의 목표만 상한으로 올린다. 표본 크기는 열 목표 중 최대로
 * 정해지지만 MCV·히스토그램의 칸 수는 열마다 자기 목표를 쓴다. 그래서 다른 열은 운영과 같은 기본 목표의 통계를 표 전체에서 셈해 매번
 * 같다. 고른 열도 가짓수가 목표보다 적어, 목표가 100이든 10000이든 모든 값이 MCV에 들어 통계가 같다. 분할 부모에 걸면 자식 분할에도
 * 내려가고, 부모의 상속 통계(자식 합산 표본)도 전체를 읽는다.
 */
async function sampleWholeTables(
  owner: ReturnType<typeof postgres>,
  statistics: ProductionStatistics,
  presentColumns: ReadonlySet<string>,
): Promise<void> {
  const [setting] = await owner<{ target: number }[]>`select current_setting('default_statistics_target')::int as target`;
  const defaultTarget = Number(setting?.target ?? 100);
  const tables = await owner<{ relation: string; children: string[] }[]>`
    select n.nspname || '.' || c.relname as relation,
           array_remove(array_agg(cn.nspname || '.' || child.relname), null) as children
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      left join pg_inherits i on i.inhparent = c.oid
      left join pg_class child on child.oid = i.inhrelid
      left join pg_namespace cn on cn.oid = child.relnamespace
     where c.relkind in ('r', 'p') and not c.relispartition and n.nspname in ('core', 'mart', 'app')
     group by 1
     order by 1`;
  for (const { relation, children } of tables) {
    const [counted] = await owner.unsafe<{ rows: number }[]>(`select count(*)::float8 as rows from ${quoted(relation)}`);
    const rows = Number(counted?.rows ?? 0);
    // 기본 표본보다 작은 표는 이미 전체를 읽는다.
    if (rows <= 300 * defaultTarget) continue;
    // 표본 상한보다 큰 표는 다시 무작위 표본이 된다. 합성 자료가 그만큼 자라면 조용히 흔들리지 않고 여기서 멈춘다.
    if (rows > wholeTableSampleRows) {
      throw new Error(`${relation}이 ${rows}행이라 ANALYZE 표본(${wholeTableSampleRows}행)이 표 전체를 못 읽는다 — 합성 자료를 줄인다`);
    }
    const known = [relation, ...children].map((name) => statistics.distinct[name] ?? {});
    const column = await fewValuedColumn(owner, relation, known, presentColumns, defaultTarget);
    await owner.unsafe(`alter table ${quoted(relation)} alter column "${column}" set statistics ${wholeTableStatisticsTarget}`);
  }
}

/**
 * 가짓수가 목표 이하인 열을 고른다. 후보는 운영 통계에서 서로 다른 값이 적은 열부터 보고(분할 부모는 자식 분할의 통계), 실제 가짓수는
 * 합성 자료에서 센다. 운영과 합성의 값 분포가 달라도 판정은 합성 자료로 한다.
 */
async function fewValuedColumn(
  owner: ReturnType<typeof postgres>,
  relation: string,
  known: readonly Readonly<Record<string, number>>[],
  presentColumns: ReadonlySet<string>,
  target: number,
): Promise<string> {
  const candidates = new Map<string, number>();
  for (const columns of known) {
    for (const [column, value] of Object.entries(columns)) {
      if (value < 1 || value > target || !presentColumns.has(`${relation}.${column}`)) continue;
      candidates.set(column, Math.min(value, candidates.get(column) ?? value));
    }
  }
  const ordered = [...candidates].sort(([leftColumn, left], [rightColumn, right]) => left - right || leftColumn.localeCompare(rightColumn));
  for (const [column] of ordered) {
    const [counted] = await owner.unsafe<{ values: number }[]>(`select count(distinct "${column}")::int as values from ${quoted(relation)}`);
    if (Number(counted?.values) <= target) return column;
  }
  throw new Error(`${relation}: 값이 ${target}가지 이하인 열이 없어 ANALYZE 표본을 표 전체로 넓힐 열을 고르지 못했다`);
}

/**
 * 합성 자료를 채운 뒤 owner 연결로 부른다. 열 고정 → 표 전체 표본 → ANALYZE → 행 수 교체 순서다. 교체 뒤에는 ANALYZE를 다시 돌리지 않는다
 * (autovacuum도 표마다 끈다) — 돌리면 행 수가 축소 값으로 돌아간다.
 */
export async function applyStatistics(owner: ReturnType<typeof postgres>, statistics: ProductionStatistics): Promise<void> {
  const present = new Set((await owner<{ relation: string }[]>`
    select n.nspname || '.' || c.relname as relation
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and (n.nspname in ('core', 'mart', 'app') or n.nspname || '.' || c.relname in ${owner(ledgerRelations)})`).map((row) => row.relation));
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
  await sampleWholeTables(owner, statistics, presentColumns);
  await owner.unsafe("analyze");
  for (const [relation, tuples] of Object.entries(withPublicationLedger(statistics))) {
    if (!present.has(relation) || tuples === 0) continue;
    const [schema, table] = relation.split(".");
    // 표와 그 표의 색인 모두 같은 행 수로 둔다. 색인 비용도 색인의 reltuples로 셈한다.
    await owner`
      update pg_class c set reltuples = ${tuples}, relpages = greatest(pg_relation_size(c.oid) / current_setting('block_size')::int, 1)
       where c.oid = ${`${schema}.${table}`}::regclass
          or c.oid in (select indexrelid from pg_index where indrelid = ${`${schema}.${table}`}::regclass)`;
  }
}

