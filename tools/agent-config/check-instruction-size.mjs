/** @module 책임: 에이전트가 한 폴더에서 함께 읽는 AGENTS.md 사슬의 바이트 합을 상한과 merge-base 대비로 판정한다. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CHANGED_BASE_ENV, resolveChangedBase } from "../git/changed-paths.mjs";

/**
 * Codex는 뿌리에서 작업 폴더까지 이어지는 AGENTS.md를 이어 붙여 기본 32KiB(`project_doc_max_bytes`)까지만 읽고
 * 나머지는 말없이 버린다. 전역 지침 몫 4KiB를 남긴 28KiB를 사슬 하나의 상한으로 둔다(새 프로젝트 가이드
 * AI-작업-세팅 §1, #573). 상한을 문서에만 적은 저장소는 다음 날 넘었고 석 달 뒤 1.9배가 됐다 — 그래서 검사기다.
 */
export const CHAIN_LIMIT_BYTES = 28 * 1024;

/** 외부 스킬 원문 사본 안의 AGENTS.md는 그 스킬의 본문이지 이 저장소의 지침 사슬이 아니다. */
const VENDORED = /(?:^|\/)\.(?:agents|claude)\//u;

function git(repoRoot, args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
}

/** 추적되는 지침 파일 중 외부 스킬 사본을 뺀 것. 사슬의 끝이 될 수 있는 모든 폴더가 여기서 나온다. */
export function listInstructionFiles(trackedPaths) {
  return trackedPaths
    .filter((item) => /(?:^|\/)AGENTS\.md$/u.test(item) && !VENDORED.test(item))
    .sort();
}

/** `apps/web/AGENTS.md`의 사슬은 뿌리 `AGENTS.md` + `apps/AGENTS.md`(있으면) + 그 자신이다. */
export function chainOf(file, files) {
  const set = new Set(files);
  const segments = file.split("/").slice(0, -1);
  const chain = [];
  for (let depth = 0; depth <= segments.length; depth += 1) {
    const candidate = [...segments.slice(0, depth), "AGENTS.md"].join("/");
    if (set.has(candidate)) chain.push(candidate);
  }
  return chain;
}

/**
 * 판정은 원장 없이 git만 본다(ADR 0042의 변경 범위 방식). 상한 안이면 통과다. 상한을 넘은 사슬은 merge-base보다
 * 커지면 실패한다 — 이미 넘친 지침을 고치는 사람은 같은 변경에서 줄이거나, 적어도 늘리지 않아야 한다.
 * 규칙을 더하고 싶으면 문장 대신 lint·hook으로 옮기는 것이 이 검사가 가리키는 길이다.
 */
export function judgeChains({ files, sizeNow, sizeAtBase, limit = CHAIN_LIMIT_BYTES }) {
  const results = files.map((file) => {
    const chain = chainOf(file, files);
    // 사슬의 파일마다 지금·기준 크기를 남긴다. 뿌리만 고친 사람이 apps/web 사슬로 막혔을 때 어느 파일이 늘었는지 보게 한다.
    const parts = chain.map((item) => ({ file: item, now: sizeNow(item), base: sizeAtBase(item) }));
    const now = parts.reduce((sum, part) => sum + part.now, 0);
    const base = parts.reduce((sum, part) => sum + part.base, 0);
    const over = now > limit;
    const grew = now > base;
    return { file, chain, parts, now, base, over, failed: over && grew };
  });
  return { results, failed: results.filter((result) => result.failed) };
}

/**
 * 기준 ref를 정한다. `--base`가 먼저이고 값이 비면 자동 탐색으로 강등하지 않고 멈춘다. `--changed` 드라이버는 env에
 * 사람이 읽는 `ref@짧은커밋`을 넣으므로 끝의 16진 커밋만 떼어 쓴다. `HEAD@{1}`처럼 `@`가 ref 문법의 일부인 값은 그대로 둔다.
 */
export function baseFromArgs({ args, env }) {
  const index = args.indexOf("--base");
  if (index >= 0) {
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error("--base 옵션에는 ref 값이 필요합니다.");
    return value;
  }
  const fromEnv = env[CHANGED_BASE_ENV] || undefined;
  if (!fromEnv) return undefined;
  const commit = /@([0-9a-f]{7,40})$/u.exec(fromEnv);
  return commit ? commit[1] : fromEnv;
}

function formatBytes(bytes) {
  return `${bytes.toLocaleString("en-US")}B(${(bytes / 1024).toFixed(1)}KiB)`;
}

function main() {
  const repoRoot = fileURLToPath(new URL("../../", import.meta.url));
  const files = listInstructionFiles(git(repoRoot, ["ls-files", "-z"]).split("\0").filter(Boolean));
  // 드라이버가 넘긴 기준(CI의 `--base origin/main`)을 따른다. 없으면 다른 변경 범위 검사와 같은 자동 탐색이다.
  const args = process.argv.slice(2).filter((item) => item !== "--");
  const scope = resolveChangedBase({ repoRoot, base: baseFromArgs({ args, env: process.env }) });
  const baseCommit = scope.kind === "unresolved" ? null : scope.commit;

  const sizeNow = (file) => {
    const absolute = path.join(repoRoot, file);
    return existsSync(absolute) ? readFileSync(absolute).byteLength : 0;
  };
  const sizeAtBase = (file) => {
    // 기준을 못 정하면 기준 크기를 0으로 본다. 그러면 상한을 넘은 사슬은 모두 실패해 판정이 느슨해지지 않는다.
    if (baseCommit === null) return 0;
    try {
      return Number(git(repoRoot, ["cat-file", "-s", `${baseCommit}:${file}`]).trim());
    } catch {
      return 0;
    }
  };

  const { results, failed } = judgeChains({ files, sizeNow, sizeAtBase });
  for (const result of results) {
    const mark = result.failed ? "실패" : result.over ? "넘침(늘지 않음)" : "통과";
    console.log(`${mark} ${result.file}: ${formatBytes(result.now)} / 상한 ${formatBytes(CHAIN_LIMIT_BYTES)} — ${result.chain.join(" + ")}`);
  }
  if (failed.length > 0) {
    console.error(
      [
        "",
        `AGENTS.md 사슬이 상한 ${formatBytes(CHAIN_LIMIT_BYTES)}을 넘은 채 기준(${scope.kind === "unresolved" ? "없음" : scope.ref})보다 커졌습니다.`,
        "Codex는 32KiB 뒤를 말없이 버리므로 늘어난 문장은 그 폴더에서 일하는 에이전트에게 닿지 않습니다.",
        "고치는 법: 늘린 만큼 같은 사슬에서 줄이십시오. 꺾이면 안 되는 규칙은 문장 대신 lint·architecture 검사·hook으로 옮기고,",
        "저장소만 봐도 아는 설명(폴더 지도, 코드가 말하는 구조)은 지우십시오. 사슬은 뿌리 AGENTS.md부터 그 폴더까지라,",
        "뿌리를 늘려도 이미 넘친 폴더 사슬이 함께 커져 막힙니다. 파일별 지금/기준 크기:",
        ...failed.flatMap((result) => [
          `- ${result.file} 사슬`,
          ...result.parts.map((part) => `    ${part.file}: ${formatBytes(part.now)} (기준 ${formatBytes(part.base)})${part.now > part.base ? " ← 늘었음" : ""}`),
        ]),
      ].join("\n"),
    );
    process.exitCode = 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
