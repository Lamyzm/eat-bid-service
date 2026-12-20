/**
 * @module 책임: 화면 결함 막기 e2e(#1166)의 옛 위반 목록이 기준 commit보다 늘지 않았는지 본다. 목록에 무엇이 남아야 하는지(사라진
 * 열쇠)는 e2e가 실제 화면으로 판정하고, 여기서는 손으로 늘린 열쇠만 막는다 — 새 위반은 목록에 싣지 않고 고친다(ADR 0042·0075 방식).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHANGED_BASE_ENV, resolveChangedBase } from "../git/changed-paths.mjs";
import { grownKeys, parseBaseline } from "./web-boundaries/baseline.mjs";

const SCREEN_GUARD_BASELINE_PATH = "apps/web/e2e/support/screen-guard-baseline.json";
/** e2e가 아는 검사 갈래다. 목록에 다른 이름이 있으면 어느 시험도 그 열쇠를 판정하지 않아 영원히 남는다. */
const SCREEN_GUARD_RULES = Object.freeze(
  new Set(["pointer-cursor", "pointer-hover", "pointer-focus-visible", "shift-navigation", "shift-selection", "interaction-long-task"]),
);

function screenGuardFailures(current, before) {
  const failures = [];
  for (const rule of current.keys()) if (!SCREEN_GUARD_RULES.has(rule)) failures.push(`알 수 없는 갈래 '${rule}'는 목록에 둘 수 없습니다.`);
  for (const item of grownKeys(current, before)) failures.push(`목록이 늘었습니다: ${item.rule} '${item.key}'. 새 위반은 목록에 싣지 않고 고칩니다.`);
  return failures;
}

function main() {
  const repoRoot = process.env.SCREEN_GUARD_ROOT ? path.resolve(process.env.SCREEN_GUARD_ROOT) : fileURLToPath(new URL("../../", import.meta.url));
  const file = path.join(repoRoot, SCREEN_GUARD_BASELINE_PATH);
  if (!existsSync(file)) throw new Error(`${SCREEN_GUARD_BASELINE_PATH}가 없습니다.`);
  const current = parseBaseline(readFileSync(file, "utf8"));
  let before;
  try {
    const commit = resolveChangedBase({ repoRoot, base: process.env[CHANGED_BASE_ENV] || undefined }).commit;
    before = parseBaseline(execFileSync("git", ["show", `${commit}:${SCREEN_GUARD_BASELINE_PATH}`], { cwd: repoRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
  } catch {
    before = undefined;
  }
  const failures = screenGuardFailures(current, before);
  if (failures.length) {
    console.error("화면 결함 막기 목록 검사가 실패했습니다:");
    for (const failure of failures) console.error(`- ${failure}`);
    process.exitCode = 1;
    return;
  }
  const total = [...current.values()].reduce((sum, keys) => sum + keys.size, 0);
  console.log(`화면 결함 막기 목록 검사가 통과했습니다. 옛 위반 ${total}개${before === undefined ? "(첫 목록)" : ""}`);
}

main();
