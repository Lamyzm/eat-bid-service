/**
 * @module 책임: 부하 시험 하네스를 이 PC에서 확인할 때, 읽기 계획 검사와 같은 합성 운영 규모 DB(1/100 자료 + 운영 통계)를 띄워
 * 연결 주소를 파일에 쓰고, 멈춤 파일이 생길 때까지 붙잡아 둔 뒤 컨테이너를 지운다(ADR 0125 결정 5).
 *
 * 지연 숫자는 운영 크기가 아니라 하네스가 도는지 보는 용도다. 운영 크기 판정은 R2 백업을 복원한 일회용 DB에서 Argo로 돈다.
 *
 * 쓰는 법: `bun fixtures/load/hold-synthetic-database.ts <주소 JSON 경로> <멈춤 파일 경로>`
 */
import { existsSync, writeFileSync } from "node:fs";

import { disposableDatabase } from "../disposable-database.fixture";
import { advanceAppIdentities, seedSyntheticVolume } from "./synthetic-seed";

const [addressFile, stopFile] = process.argv.slice(2);
if (addressFile === undefined || stopFile === undefined) throw new Error("쓰는 법: bun fixtures/load/hold-synthetic-database.ts <주소 JSON> <멈춤 파일>");

await disposableDatabase({
  task: "load-1006",
  migrationApplyCount: 1,
  seed: (owner) => seedSyntheticVolume(owner as never),
}).withDatabase(async (database) => {
  await advanceAppIdentities(database.owner as never);
  writeFileSync(addressFile, JSON.stringify({ ownerUrl: database.ownerUrl, apiUrl: database.apiUrl }));
  console.log(`합성 DB 준비: ${addressFile}`);
  while (!existsSync(stopFile)) await Bun.sleep(1_000);
});
console.log("합성 DB를 지웠다.");
