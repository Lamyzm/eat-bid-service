/**
 * @module 책임: 개발 DB 컨테이너(`eatbid.layer=dev-database`)마다 만든 worktree를 label로 남기고, 그 worktree가
 * 저장소에서 사라졌으며 아무도 붙어 있지 않은 컨테이너와, 주인 프로세스가 죽은 시험 DB 컨테이너를 버리는 회수 규칙을
 * 소유한다(#857, #1283). 프로세스 회수는 session-processes.mjs가, 둘을 함께 부르는 명령은 leftovers.mjs가 맡는다.
 *
 * 이름(`eatbid-dev-<N>`)의 N으로 worktree를 찾지 않는다. 2026-12-11에 `eatbid-dev-712`는 712 가지의 worktree가
 * 없는데도 다른 worktree의 세션이 쓰고 있었다 — 이름은 사람이 붙인 별명이지 주인 기록이 아니다. 그래서 주인은
 * 기동할 때 단 label만 믿고, label이 없는 옛 컨테이너는 지우지 않고 이름만 알린다.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";

import { docker, queryValue, removeContainer } from "./container.mjs";
import { processExists } from "./process-table.mjs";

export const DEV_DATABASE_LABEL = "eatbid.layer=dev-database";
export const WORKTREE_LABEL_KEY = "eatbid.worktree";
export const REPOSITORY_LABEL_KEY = "eatbid.repository";

/** git은 `F:/a/b`, Node는 `F:\a\b\`를 낸다. Windows 경로는 대소문자도 같은 자리다. */
export function normalizePath(value, platform = process.platform) {
  const resolved = platform === "win32" ? path.win32.resolve(value) : path.posix.resolve(value);
  const unified = resolved.replaceAll("\\", "/").replace(/\/+$/u, "");
  return platform === "win32" ? unified.toLowerCase() : unified;
}

function git(cwd, args) {
  const result = spawnSync("git", ["-C", cwd, ...args], { encoding: "utf8", windowsHide: true });
  if (result.error || result.status !== 0) {
    throw new Error(`git ${args[0]} 실패: ${(result.stderr ?? result.error?.message ?? "").trim()}`);
  }
  return result.stdout;
}

/** 이 checkout이 속한 저장소의 식별(공통 git 디렉터리)이다. 다른 clone의 개발 DB를 이 저장소 기준으로 판정하지 않는다. */
export function repositoryIdentity(repoRoot) {
  return normalizePath(git(repoRoot, ["rev-parse", "--path-format=absolute", "--git-common-dir"]).trim());
}

/** git이 지금 등록해 둔 worktree 경로들이다. 디렉터리가 남아 있어도 등록에서 빠졌으면 사라진 worktree다. */
export function registeredWorktrees(repoRoot) {
  return new Set(
    git(repoRoot, ["worktree", "list", "--porcelain"])
      .split(/\r?\n/u)
      .filter((line) => line.startsWith("worktree "))
      .map((line) => normalizePath(line.slice("worktree ".length))),
  );
}

/** 기동할 때 붙이는 주인 label이다. `startContainer`가 이 값을 그대로 `--label`로 넘긴다. */
export function ownerLabels(repoRoot) {
  return [
    `${WORKTREE_LABEL_KEY}=${normalizePath(repoRoot)}`,
    `${REPOSITORY_LABEL_KEY}=${repositoryIdentity(repoRoot)}`,
  ];
}

/** 데몬이 응답하지 않으면 `docker ps`는 끝없이 기다린다. 그러면 회수 작업자가 남고 뒤의 일이 돌지 않는다(#1563). */
const LIST_TIMEOUT_MS = 30_000;

export function listDevContainers() {
  const output = docker([
    "ps", "--all", "--filter", `label=${DEV_DATABASE_LABEL}`,
    "--format", `{{.Names}}\t{{.State}}\t{{.Label "${WORKTREE_LABEL_KEY}"}}\t{{.Label "${REPOSITORY_LABEL_KEY}"}}`,
  ], { timeout: LIST_TIMEOUT_MS }).stdout.trim();
  if (!output) return [];
  return output.split(/\r?\n/u).map((line) => {
    const [name, state, worktree, repository] = line.split("\t");
    return { name, running: state === "running", worktree: worktree || undefined, repository: repository || undefined };
  });
}

/**
 * 지울 후보와 남길 이유를 가른다. 지우려면 넷이 모두 맞아야 한다: 주인 label이 있고, 이 저장소의 것이고,
 * 그 worktree가 등록에서 빠졌고, 아무도 붙어 있지 않다. 하나라도 모르면 남긴다.
 */
export function judgeDevContainers(containers, { repository, worktrees, connectedClients }) {
  return containers.map((container) => {
    if (!container.worktree || !container.repository) return { container, action: "keep", reason: "주인 label 없음(옛 컨테이너)" };
    if (container.repository !== repository) return { container, action: "keep", reason: "다른 저장소의 컨테이너" };
    if (worktrees.has(container.worktree)) return { container, action: "keep", reason: "worktree가 남아 있음" };
    const clients = container.running ? connectedClients(container.name) : 0;
    if (clients === undefined) return { container, action: "keep", reason: "연결 수를 알 수 없음" };
    if (clients > 0) return { container, action: "keep", reason: `연결 ${clients}개가 붙어 있음` };
    return { container, action: "remove", reason: `worktree 사라짐(${container.worktree})` };
  });
}

/** 자기 조회 말고 붙어 있는 client 연결 수다. 다른 worktree의 세션이 같은 컨테이너를 쓰고 있으면 여기서 드러난다. */
function connectedClients(name) {
  try {
    return Number(queryValue(
      name,
      "select count(*) from pg_stat_activity where backend_type = 'client backend' and pid <> pg_backend_pid()",
      { database: "postgres" },
    ));
  } catch {
    return undefined;
  }
}

/**
 * 주인 worktree가 사라진 개발 DB를 버리고 지운 이름을 `say`로 남긴다. `reportKept`를 끄면 남긴 것의 이유는 말하지
 * 않는다(`up`이 매번 목록을 늘어놓지 않게). `apply`를 끄면 지우지 않고 말만 한다. 지운 이름 목록을 돌려준다.
 */
export function reapAbandonedDevContainers(repoRoot, { say = (message) => process.stdout.write(`${message}\n`), reportKept = true, apply = true } = {}) {
  const verdicts = judgeDevContainers(listDevContainers(), {
    repository: repositoryIdentity(repoRoot),
    worktrees: registeredWorktrees(repoRoot),
    connectedClients,
  });
  const removed = [];
  for (const { container, action, reason } of verdicts) {
    if (action === "remove") {
      if (apply) removeContainer(container.name);
      removed.push(container.name);
      say(`[reap] 개발 DB를 ${apply ? "버렸습니다" : "버릴 예정입니다"}: ${container.name} — ${reason}`);
    } else if (reportKept) {
      say(`[reap] 남김: ${container.name} — ${reason}`);
    }
  }
  return removed;
}

/**
 * 시험 DB의 이름과 label이다. 원본은 `apps/server/fixtures/test-container-reaper.fixture.ts`인데 Bun 전용이라 Node에서
 * import할 수 없어 옮겨 적는다. 어긋나면 reap.test.mjs의 대조 시험이 실패한다.
 */
export const TEST_DATABASE_LABEL = "eatbid.reap=owner-pid";
const TEST_DATABASE_NAME = /^eatbid-.+-(\d+)-(\d{13})$/u;
const PID_REUSE_SLACK_MS = 2_000;

/**
 * 시험 DB마다 이름에 든 주인 프로세스가 죽었는지 본다. 시험은 자기 컨테이너를 스스로 지우므로, 남은 것은 세션이나 시간 초과가
 * 강제로 끊은 시험의 것이다.
 *
 * 죽었는지는 `exists`로 지금 다시 묻는다. `startedAtOf`가 읽는 프로세스 표는 컨테이너 목록보다 먼저 만들어져, 그 사이에 시작한
 * 시험이 표에 없다. 표에 없다는 이유로 지우면 도는 시험의 DB를 지운다. 표는 PID가 재사용됐는지 볼 때만 쓴다.
 */
export function judgeTestContainers(names, startedAtOf, { exists = processExists } = {}) {
  return names.map((name) => {
    const [, pid, createdAt] = TEST_DATABASE_NAME.exec(name) ?? [];
    if (!pid) return { name, action: "keep", reason: "이름에 주인이 없음" };
    if (!exists(Number(pid))) return { name, action: "remove", reason: `주인 프로세스가 끝남(PID ${pid})` };
    const startedAt = startedAtOf(Number(pid));
    if (Number.isFinite(startedAt) && startedAt > Number(createdAt) + PID_REUSE_SLACK_MS) {
      return { name, action: "remove", reason: `주인 PID ${pid}를 다른 프로세스가 다시 씀` };
    }
    return { name, action: "keep", reason: `주인 프로세스가 살아 있음(PID ${pid})` };
  });
}

/** 주인이 죽은 시험 DB를 버린다. 다른 저장소의 컨테이너는 이 label이 없어 목록에 오르지 않는다. */
export function reapAbandonedTestContainers(startedAtOf, { say, apply }) {
  const output = docker(["ps", "--all", "--filter", `label=${TEST_DATABASE_LABEL}`, "--format", "{{.Names}}"], { timeout: LIST_TIMEOUT_MS }).stdout.trim();
  const verdicts = judgeTestContainers(output ? output.split(/\r?\n/u) : [], startedAtOf);
  for (const { name, action, reason } of verdicts) {
    if (action === "remove" && apply) removeContainer(name);
    say(`[reap] ${action === "keep" ? "남김" : apply ? "시험 DB를 버렸습니다" : "시험 DB를 버릴 예정입니다"}: ${name} — ${reason}`);
  }
  return verdicts;
}
