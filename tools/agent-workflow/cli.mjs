/** @module 책임: `pnpm workflow:*`·`work:start`·`board:sync` 명령 이름을 pull request 열기·병합 열차·릴리스 태그·Argo smoke·일 시작·보드 맞추기 절차에 연결한다. */
import { runArgoSmoke } from "./argo-smoke.mjs";
import { ensureOnBoard, runBoardSync } from "./board.mjs";
import { runMergeTrain } from "./merge-train.mjs";
import { runPullRequest } from "./pull-request.mjs";
import { runTag } from "./tag.mjs";
import { runWorkStart } from "./work-start.mjs";

async function main() {
  const command = process.argv[2];
  if (command === "pr") return runPullRequest({ args: process.argv.slice(3) });
  if (command === "argo-smoke") return runArgoSmoke();
  if (command === "tag") return runTag();
  if (command === "start") return runWorkStart({ args: process.argv.slice(3) });
  if (command === "board-review") return void ensureOnBoard({ number: Number.parseInt(process.argv[3], 10), status: "review" });
  if (command === "board-sync") return runBoardSync({ args: process.argv.slice(3) });
  if (command === "train") return runMergeTrain({ args: process.argv.slice(3) });
  throw new Error(`Unknown workflow command: ${command ?? "missing"} (pr | train | tag | argo-smoke | start | board-sync)`);
}

main().catch((error) => {
  process.stderr.write(`eatbid workflow command failed: ${error?.message ?? String(error)}\n`);
  process.exitCode = 1;
});
