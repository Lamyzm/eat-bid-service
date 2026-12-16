/**
 * @module 책임: 부하 시험 하네스를 이 PC에서 확인할 때, 읽기 계획 검사와 같은 합성 운영 규모 DB(1/100 자료 + 운영 통계)를 띄워
 * 연결 주소를 파일에 쓰고, 멈춤 파일이 생길 때까지 붙잡아 둔 뒤 컨테이너를 지운다(ADR 0125 결정 5).
 *
 * 지연 숫자는 운영 크기가 아니라 하네스가 도는지 보는 용도다. 운영 크기 판정은 R2 백업을 복원한 일회용 DB에서 Argo로 돈다.
 *
 * 쓰는 법: `bun fixtures/load/hold-synthetic-database.ts <주소 JSON 경로> <멈춤 파일 경로>`
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { disposableDatabase } from "../disposable-database.fixture";
import { applyStatistics, type ProductionStatistics } from "../read-plan/plan-statistics";

const [addressFile, stopFile] = process.argv.slice(2);
if (addressFile === undefined || stopFile === undefined) throw new Error("쓰는 법: bun fixtures/load/hold-synthetic-database.ts <주소 JSON> <멈춤 파일>");
const readPlan = resolve(import.meta.dir, "../read-plan");
const syntheticVolume = readFileSync(join(readPlan, "synthetic-volume.sql"), "utf8");
const statistics = JSON.parse(readFileSync(join(readPlan, "production-statistics.json"), "utf8")) as ProductionStatistics;

await disposableDatabase({
  task: "load-1006",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await owner.unsafe(syntheticVolume);
    await applyStatistics(owner, statistics);
  },
}).withDatabase(async (database) => {
  // 합성 자료는 app 표에 ID를 직접 넣었다. identity가 그 뒤로 넘어가야 시드의 INSERT가 충돌하지 않는다.
  await database.owner.unsafe(`
    do $$ declare c record; begin
      for c in select n.nspname, t.relname, a.attname from pg_attribute a
                 join pg_class t on t.oid = a.attrelid join pg_namespace n on n.oid = t.relnamespace
                where a.attidentity <> '' and n.nspname = 'app' and t.relkind = 'r' loop
        execute format('select setval(pg_get_serial_sequence(%L, %L), coalesce((select max(%I) from %I.%I), 0) + 1, false)',
                       c.nspname || '.' || c.relname, c.attname, c.attname, c.nspname, c.relname);
      end loop;
    end $$`);
  writeFileSync(addressFile, JSON.stringify({ ownerUrl: database.ownerUrl, apiUrl: database.apiUrl }));
  console.log(`합성 DB 준비: ${addressFile}`);
  while (!existsSync(stopFile)) await Bun.sleep(1_000);
});
console.log("합성 DB를 지웠다.");
