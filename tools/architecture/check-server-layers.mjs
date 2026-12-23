/**
 * @module 책임: 서버의 계층 방향·모듈 사이 내부 import·순환 검사(`apps/server/tools/check-architecture.ts`)를 architecture gate에 잇고, 옛 위반 목록과
 * 견주어 새 위반만 실패로 보고한다(ADR 0131 결정 9).
 */
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { judgeWithList } from "./old-violation-list.mjs";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
const { checkArchitecture } = await import(pathToFileURL(path.join(repoRoot, "apps/server/tools/check-architecture.ts")).href);
const violations = checkArchitecture({ projectPath: path.join(repoRoot, "apps/server/tsconfig.json") });

const { fresh, failures, listCount } = judgeWithList({
  repoRoot,
  listPath: "tools/architecture/server-boundaries/layer-baseline.json",
  comment: "서버 계층 검사(ADR 0131 결정 9)의 옛 위반.",
  pruneCommand: "bun tools/architecture/check-server-layers.mjs --prune-baseline",
  // 지금 어기는 두 규칙만 목록에 적는다. 나머지는 옛 위반이 없어 바로 실패한다.
  rules: new Set(["cross-feature-internal-import", "source-dependency-cycle"]),
  findings: violations,
  prune: process.argv.includes("--prune-baseline"),
});

if (fresh.length || failures.length) {
  console.error("서버 계층 검사가 실패했습니다:");
  for (const item of fresh) console.error(`- apps/server/${item.file}:${item.line} [${item.rule}] ${item.message}`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`서버 계층 검사가 통과했습니다. 옛 위반 목록 ${listCount}개`);
}
