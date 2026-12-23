/** @module 책임: `pnpm workflow:*` 명령 이름을 pull request 열기·병합 열차·릴리스 태그·운영 마이그레이션 시험 기록·Argo smoke·로컬 부하 시험·보드 맞추기 절차에 연결한다. */
import { runArgoSmoke } from "./argo-smoke.mjs";
import { runBoardSync } from "./board.mjs";
import { runLoadTest } from "./load-test.mjs";
import { runMergeTrain } from "./merge-train.mjs";
import { runMigrationRehearsal } from "./migration-rehearsal.mjs";
import { runPullRequest } from "./pull-request.mjs";
import { runTag } from "./tag.mjs";

async function main() {
  const command = process.argv[2];
  if (command === "pr") return runPullRequest({ args: process.argv.slice(3) });
  if (command === "argo-smoke") return runArgoSmoke();
  if (command === "load-test") return runLoadTest();
  if (command === "tag") return runTag();
  if (command === "train") return runMergeTrain({ args: process.argv.slice(3) });
  if (command === "board-sync") return runBoardSync({ args: process.argv.slice(3) });
  if (command === "migration-rehearsal") return runMigrationRehearsal({ args: process.argv.slice(3) });
  throw new Error(`Unknown workflow command: ${command ?? "missing"} (pr | train | tag | migration-rehearsal | argo-smoke | load-test | board-sync)`);
}

main().catch((error) => {
  process.stderr.write(`eatbid workflow command failed: ${error?.message ?? String(error)}\n`);
  process.exitCode = 1;
});
