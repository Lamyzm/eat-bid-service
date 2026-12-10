/** @module 책임: 변경 범위 검사들이 같은 규칙으로 merge-base와 변경 경로 집합을 얻도록 Git 조회와 범위 판정을 한 곳에 둔다. */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

export const CHANGED_PATHS_ENV = "EATBID_CHANGED_PATHS";
export const CHANGED_BASE_ENV = "EATBID_CHANGED_BASE";
export const DEFAULT_BASE_CANDIDATES = Object.freeze(["origin/main", "main"]);
const compare = (left, right) => (left < right ? -1 : left > right ? 1 : 0);

function git(repoRoot, args) {
  return execFileSync("git", args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
}

function commitOf(repoRoot, ref) {
  try {
    return git(repoRoot, ["rev-parse", "--verify", "--quiet", "--end-of-options", `${ref}^{commit}`]).trim() || null;
  } catch {
    return null;
  }
}

function mergeBase(repoRoot, left, right) {
  try {
    return git(repoRoot, ["merge-base", left, right]).trim() || null;
  } catch {
    return null;
  }
}

/**
 * 기준 commit을 정한다. 명시한 base가 해석되지 않으면 조용히 약해지는 대신 설정 오류로 던진다.
 * 자동 탐색은 origin/main → main 순서로 처음 해석되는 후보 하나만 본다. 여러 worktree를 쓰는
 * 저장소에서 로컬 main은 루트 작업본이 쥔 채 갱신되지 않는 포인터라 믿을 수 없고, 그 뒤처진 main을
 * 기준으로 삼으면 남이 이미 병합한 경로까지 범위에 섞인다. origin/main은 fetch가 늦어 오래돼도 범위가
 * 넓어질 뿐 좁아지지 않으므로 먼저 본다. 로컬 main은 원격이 없는 저장소를 위한 대체 후보다. 고른 후보와의 merge-base가
 * HEAD와 같으면(main 자체이거나 branch에 아직 commit이 없는 경우) HEAD가 기준이 되어 작업 트리 변경만 범위가 된다.
 * 후보 branch가 하나도 없으면 unresolved이며, 그 처리는 호출한 검사기가 정한다.
 */
export function resolveChangedBase({ repoRoot, base, candidates = DEFAULT_BASE_CANDIDATES }) {
  const root = path.resolve(repoRoot);
  const head = commitOf(root, "HEAD");
  if (!head) return { kind: "unresolved", reason: "HEAD commit이 없어 변경 범위를 정할 수 없습니다." };
  if (base !== undefined && base !== "") {
    if (/[\0\r\n]/u.test(base) || base.startsWith("-")) {
      throw new Error(`안전하지 않은 base ref입니다: ${JSON.stringify(base)}`);
    }
    const commit = commitOf(root, base);
    const merge = commit && mergeBase(root, head, commit);
    if (!merge) throw new Error(`명시한 base를 HEAD의 공통 조상으로 해석하지 못했습니다: ${base}`);
    return { kind: "explicit", ref: base, commit: merge, head };
  }
  for (const candidate of candidates) {
    const commit = commitOf(root, candidate);
    if (!commit) continue;
    const merge = mergeBase(root, head, commit);
    if (!merge) continue;
    // 앞선 후보에서 멈춘다. origin/main과의 merge-base가 HEAD라면 HEAD는 이미 원격에 있는 commit이다. 여기서 뒤처진
    // 로컬 main으로 넘어가면 남이 병합한 commit까지 "바뀐 경로"로 세어, 가지에 첫 commit을 만드는 pre-commit이
    // 1,666개 경로를 검사하고 비교형 검사는 남의 변경을 내 변경으로 판정했다(#573).
    if (merge !== head) return { kind: "merge-base", ref: candidate, commit: merge, head };
    return { kind: "head", ref: "HEAD", commit: head, head };
  }
  return {
    kind: "unresolved",
    reason: `기준 branch(${candidates.join(", ")})를 찾지 못해 변경 범위를 정할 수 없습니다.`,
  };
}

/** base 이후 추가·복사·수정·이름 변경된 추적 파일과 untracked 파일 중 지금 존재하는 경로를 정렬해 돌려준다. */
export function listChangedPaths({ repoRoot, baseCommit }) {
  const root = path.resolve(repoRoot);
  const split = (output) =>
    output
      .split("\0")
      .filter(Boolean)
      .map((item) => item.replaceAll("\\", "/"));
  const tracked = split(git(root, ["diff", "--name-only", "--diff-filter=ACMR", "-z", baseCommit, "--"]));
  const untracked = split(git(root, ["ls-files", "--others", "--exclude-standard", "-z"]));
  return [...new Set([...tracked, ...untracked])]
    .filter((item) => existsSync(path.join(root, item)))
    .sort(compare);
}

/**
 * `--changed` 드라이버는 env에 사람이 읽는 `ref@짧은커밋`을 넣는다. 범위 목록 없이 기준만 다시 해석하는 검사기는 끝의
 * 16진 커밋만 떼어 쓴다. `HEAD@{1}`처럼 `@`가 ref 문법의 일부인 값은 그대로 둔다.
 */
export function baseRefFromEnvironment(value) {
  if (!value) return undefined;
  return value.match(/@([0-9a-f]{7,40})$/u)?.[1] ?? value;
}

export function argumentValue(args, name) {
  const index = args.indexOf(name);
  if (index < 0) return undefined;
  const value = args[index + 1];
  // 값이 빠진 `--base`를 무시하면 자동 탐색으로 강등돼 명시 base가 해석되지 않으면 실패한다는 성질이 깨진다.
  if (value === undefined || value.startsWith("--")) throw new Error(`${name} 옵션에는 ref 값이 필요합니다.`);
  return value;
}

/**
 * 검사기가 공유하는 범위 판정이다. 우선순위는 드라이버가 env로 넘긴 경로 목록 → `--all` → `--base`·env base →
 * 자동 탐색이다. `defaultMode`가 `all`인 검사(예외 없는 규칙을 속도 때문에만 좁히는 검사)는 `--changed`나
 * env 목록이 있을 때만 좁히고, `changed`인 검사(규칙 자체가 신규·수정 파일에 관한 검사)는 항상 기준을 찾는다.
 */
export function changedScope({ repoRoot, argv = process.argv.slice(2), env = process.env, defaultMode = "changed" }) {
  const args = argv.filter((item) => item !== "--");
  const envPaths = env[CHANGED_PATHS_ENV];
  const explicitBase = argumentValue(args, "--base");
  if (args.includes("--all")) return { mode: "all" };
  if (typeof envPaths === "string") {
    return {
      mode: "changed",
      paths: new Set(envPaths.split("\n").filter(Boolean)),
      base: { kind: "driver", ref: env[CHANGED_BASE_ENV] || "(driver)" },
    };
  }
  // 규칙에 예외가 없는 검사는 `--changed`나 드라이버 목록이 있을 때만 좁힌다. `--base`는 기준을 정할 뿐이며
  // 그것만으로 좁히면 CI의 `architecture:check -- --base origin/main`이 전체 판정을 잃는다.
  if (defaultMode === "all" && !args.includes("--changed")) return { mode: "all" };
  const base = explicitBase ?? (env[CHANGED_BASE_ENV] || undefined);
  const resolved = resolveChangedBase({ repoRoot, base });
  if (resolved.kind === "unresolved") return { mode: "unresolved", reason: resolved.reason };
  return {
    mode: "changed",
    paths: new Set(listChangedPaths({ repoRoot, baseCommit: resolved.commit })),
    base: resolved,
  };
}

/** 검사 결과 줄에 붙일 범위 설명이다. 기준을 어떻게 정했는지 사람이 한 줄로 읽을 수 있어야 한다. */
export function describeScope(scope) {
  if (scope.mode === "all") return "범위: 전체";
  if (scope.mode === "unresolved") return `범위: 미정(${scope.reason})`;
  const { base } = scope;
  const commit = base.commit ? `@${base.commit.slice(0, 7)}` : "";
  const origin =
    base.kind === "head"
      ? "HEAD 이후 작업 트리"
      : base.kind === "driver"
        ? `드라이버 전달(${base.ref})`
        : `${base.ref}${commit} merge-base 이후`;
  return `범위: ${origin} ${scope.paths.size}개 경로`;
}
