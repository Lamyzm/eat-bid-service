/**
 * @module 책임: k3d 부하 시험 회차의 prepare 단계에서, 마이그레이션·권한이 선 일회용 DB에 표본 자료를 채운다(ADR 0125 결정 5, #1016).
 * 계정·요청 계획은 이어서 load-plan.ts가 만든다.
 *
 * 쓰는 법: `bun fixtures/load/prepare-database.ts <owner DB URL> synthetic`
 * 운영 크기 표본(복원본)은 아직 이 단계가 받지 않는다 — 복원본을 넣은 DB를 쓰는 회차는 사람이 미리 채운 뒤 `data=restored`로 건너뛴다.
 */
import postgres from "postgres";

import { advanceAppIdentities, seedSyntheticVolume } from "./synthetic-seed";

const [ownerUrl, data] = process.argv.slice(2);
if (ownerUrl === undefined || (data !== "synthetic" && data !== "restored")) {
  throw new Error("쓰는 법: bun fixtures/load/prepare-database.ts <owner DB URL> <synthetic|restored>");
}
const owner = postgres(ownerUrl, { max: 1, onnotice: () => undefined });
try {
  if (data === "synthetic") {
    // 클러스터의 마이그레이션 Job은 운영 `migrate.ts`대로 기준 어휘(코드 체계·품목 원자)를 심는다. 합성 자료는 같은 고정 id로 자기 어휘를
    // 심으므로(시험 fixture는 그 시드를 건너뛴다) 갓 만든 일회용 DB의 기준 어휘를 비우고 넣는다. 다른 core·app 표는 이때 비어 있다.
    const [rows] = await owner<{ count: string }[]>`select count(*)::text as count from core.auction_attempt`;
    if (rows?.count !== "0") throw new Error("공고가 이미 있는 DB다 — 합성 자료는 갓 만든 일회용 DB에만 채운다");
    await owner.unsafe("truncate core.code_scheme cascade");
    await seedSyntheticVolume(owner);
    console.log("합성 운영 규모 자료를 채웠다.");
  }
  await advanceAppIdentities(owner);
} finally {
  await owner.end();
}
