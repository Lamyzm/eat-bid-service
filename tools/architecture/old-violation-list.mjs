/**
 * @module 책임: 서버 검사 둘(기능 폴더, 계층 방향)이 옛 위반 목록을 같은 방식으로 다루게 한다 — 목록에 없는 위반, 이미 고쳐진 항목, 기준 commit보다
 * 늘어난 항목을 실패로 돌려주고, 목록에서는 지우기만 한다.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CHANGED_BASE_ENV, baseRefFromEnvironment, resolveChangedBase } from "../git/changed-paths.mjs";
import { compareBaseline, grownKeys, parseBaseline, pruneBaseline } from "./web-boundaries/baseline.mjs";

export function judgeWithList({ repoRoot, listPath, comment, pruneCommand, rules, findings, prune }) {
  const file = path.join(repoRoot, listPath);
  let list = parseBaseline(existsSync(file) ? readFileSync(file, "utf8") : "");
  const { fresh, stale, foreign } = compareBaseline(findings, list, rules);
  if (prune) {
    list = pruneBaseline(list, stale);
    writeFileSync(file, formatList(list, `${comment} 줄어들기만 한다. 고쳐서 사라진 항목은 \`${pruneCommand}\`로 지운다.`));
    console.log(`${listPath}에서 사라진 항목 ${stale.length}개를 지웠습니다.`);
  }
  const failures = [
    ...foreign.map(({ rule, key }) => `${listPath}: ${rule}은 옛 위반을 적을 수 없는 규칙입니다('${key}').`),
    ...(prune ? [] : stale.map(({ rule, key }) => `${listPath}: ${rule} '${key}'는 이제 위반이 아닙니다. \`${pruneCommand}\`로 지우십시오.`)),
    ...grownKeys(list, listAtBase(repoRoot, listPath)).map(({ rule, key }) => `${listPath}: ${rule} '${key}'가 늘었습니다. 새 위반은 목록에 적지 않고 고칩니다.`),
  ];
  return { fresh, failures, listCount: [...list.values()].reduce((sum, keys) => sum + keys.size, 0) };
}

export function formatList(list, comment) {
  const body = { $comment: comment };
  for (const rule of [...list.keys()].sort()) body[rule] = [...list.get(rule)].sort();
  return `${JSON.stringify(body, null, 2)}\n`;
}

/**
 * 기준 commit의 목록. 그 commit에 목록 파일이 없으면 처음 싣는 목록이라 undefined다. 기준 commit을 못 찾은 것은 다르다 — 목록이 늘었는지 모르는
 * 채 통과시키지 않으려고 던진다.
 */
function listAtBase(repoRoot, listPath) {
  const base = resolveChangedBase({ repoRoot, base: baseRefFromEnvironment(process.env[CHANGED_BASE_ENV]) });
  if (base.kind === "unresolved") throw new Error(`${listPath}이 늘었는지 볼 수 없습니다. ${base.reason}`);
  const git = (...args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  if (git("ls-tree", "--name-only", base.commit, "--", listPath) === "") return undefined;
  return parseBaseline(git("show", `${base.commit}:${listPath}`));
}
