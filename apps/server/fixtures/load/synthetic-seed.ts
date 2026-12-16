/**
 * @module 책임: 부하 시험의 일회용 DB에 읽기 계획 검사와 같은 합성 운영 규모 자료(1/100 자료 + 운영 통계)를 심고, app 표의 identity를
 * 그 뒤로 넘긴다. 이 PC의 하네스 확인(hold-synthetic-database.ts)과 k3d 회차(prepare-database.ts)가 같은 채우기를 쓴다(ADR 0125 결정 5).
 */
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import type postgres from "postgres";

import { applyStatistics, type ProductionStatistics } from "../read-plan/plan-statistics";

const readPlan = resolve(import.meta.dir, "../read-plan");

export async function seedSyntheticVolume(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(readFileSync(join(readPlan, "synthetic-volume.sql"), "utf8"));
  await applyStatistics(owner as never, JSON.parse(readFileSync(join(readPlan, "production-statistics.json"), "utf8")) as ProductionStatistics);
}

/** 합성 자료는 app 표에 ID를 직접 넣었다. identity가 그 뒤로 넘어가야 계정 시드의 INSERT가 충돌하지 않는다. */
export async function advanceAppIdentities(owner: ReturnType<typeof postgres>): Promise<void> {
  await owner.unsafe(`
    do $$ declare c record; begin
      for c in select n.nspname, t.relname, a.attname from pg_attribute a
                 join pg_class t on t.oid = a.attrelid join pg_namespace n on n.oid = t.relnamespace
                where a.attidentity <> '' and n.nspname = 'app' and t.relkind = 'r' loop
        execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from %I.%I), 0) + 1, false)',
                       c.nspname || '.' || c.relname, c.attname, c.attname, c.nspname, c.relname);
      end loop;
    end $$`);
}
