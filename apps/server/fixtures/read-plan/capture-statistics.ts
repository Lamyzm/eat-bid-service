/**
 * @module 책임: 운영 규모 통계 사진(`production-statistics.json`)을 다시 뜨는 손 도구다(#375). 운영 DB에는 사람이 허락한 읽기 전용
 * 연결로만, 평소에는 로컬 운영 복원본에 돌린다. 카탈로그(`pg_class`·`pg_stats`)만 읽는다.
 *
 * 쓰는 법: `bun fixtures/read-plan/capture-statistics.ts <postgres URL> <출처 설명 파일>` (apps/server에서). 출처 설명은 UTF-8
 * 파일로 받는다 — Windows 명령 인자로 넘기면 한글이 깨진다.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import postgres from "postgres";

import { captureStatistics } from "./plan-statistics";

const [url, sourceFile] = process.argv.slice(2);
if (url === undefined || sourceFile === undefined) throw new Error("postgres URL과 출처 설명 파일을 인자로 준다");
const source = readFileSync(sourceFile, "utf8").trim();
const sql = postgres(url, { max: 1, onnotice: () => undefined });
try {
  const statistics = await captureStatistics(sql, source);
  writeFileSync(resolve(import.meta.dir, "production-statistics.json"), `${JSON.stringify(statistics, null, 2)}\n`);
  console.log(`표 ${Object.keys(statistics.relations).length}개, 열 통계 표 ${Object.keys(statistics.distinct).length}개를 적었다.`);
} finally {
  await sql.end();
}
