/**
 * @module 책임: worktree에 남은 오래된 web 빌드 결과물(`apps/web/.next*`·`storybook-static`)을 고르고 지우는 규칙을 소유한다(#1563).
 * 언제 부를지와 기록은 leftovers.mjs가 맡는다.
 *
 * 다시 만들 수 있는 폴더만 지운다. git이 무시하고, 추적하는 파일이 없고, 3일 넘게 바뀌지 않았고, 그 worktree에서 쓰는
 * 프로세스가 없는 것이다. 하나라도 확인하지 못하면 남긴다. 본 checkout은 보지 않는다.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, lstatSync, readdirSync, realpathSync, rmdirSync, unlinkSync } from "node:fs";
import path from "node:path";

import { imageName, readProcessTable } from "./process-table.mjs";
import { normalizePath } from "./reap.mjs";
import { SHELL_IMAGES, processKind } from "./session-processes.mjs";

export const STALE_AFTER_MS = 3 * 24 * 60 * 60 * 1000;
/** 여러 폴더를 지우면 몇 분이 걸린다. 그 사이에 띄운 서버를 놓치지 않게 프로세스 표를 이보다 오래 두고 쓰지 않는다. */
const TABLE_MAX_AGE_MS = 30_000;
/** 서버로 분류되지 않아도 빌드 결과물을 만들거나 내주는 명령이다. */
const USES_BUILD_OUTPUT = /\b(?:next|storybook)(?:\.js|\.cmd)?["']?\s+build\b|\bpnpm\S*\s(?:.*\s)?build(?:-storybook)?(?:\s|$)|(?<![\w-])\.next\b|storybook-static/u;

const isBuildOutputName = (name) => name === "storybook-static" || name.startsWith(".next");

/** 링크(junction 포함)가 아닌 진짜 폴더인가. 링크 너머는 다른 checkout의 것일 수 있다. */
function isRealDirectory(folder) {
  try {
    return lstatSync(folder).isDirectory();
  } catch {
    return false;
  }
}

/**
 * 등록된 worktree와 `.claude/worktrees/*`다. 본 checkout과 링크로 만든 자리는 넣지 않는다. 같은 폴더를 다른 표기(8.3 이름, junction을
 * 지나는 경로)로 두 번 받으면 하나로 모으고, 쓰는 프로세스를 찾을 때는 모든 표기를 본다 — 한 표기만 보면 도는 서버를 놓친다.
 */
export function worktreeFolders(main, registered) {
  const home = path.join(main, ".claude", "worktrees");
  const listed = isRealDirectory(home) ? readdirSync(home).map((name) => path.join(home, name)) : [];
  const skipped = normalizePath(realpathSync.native(main));
  const folders = new Map();
  for (const spelling of [...listed, ...registered]) {
    if (!isRealDirectory(spelling)) continue;
    const folder = realpathSync.native(spelling);
    const key = normalizePath(folder);
    if (key === skipped) continue;
    if (!folders.has(key)) folders.set(key, { folder, spellings: new Set([folder]) });
    folders.get(key).spellings.add(spelling);
  }
  return [...folders.values()];
}

/** worktree 하나의 빌드 결과물 폴더다. 거치는 폴더나 후보 자체가 링크면 넣지 않는다. */
export function findBuildOutputs(folder) {
  const web = path.join(folder, "apps", "web");
  if (![folder, path.join(folder, "apps"), web].every(isRealDirectory)) return [];
  return readdirSync(web).filter(isBuildOutputName).map((name) => path.join(web, name)).filter(isRealDirectory);
}

/**
 * 크기와 그 안에서 가장 최근에 바뀐 시각이다. 링크는 따라가지 않는다. 폴더의 시각도 본다 — cache에서 되살린 파일은 옛 시각을
 * 그대로 달 수 있다. `recentSince`보다 새 것을 만나면 거기서 멈춘다. 하나라도 읽지 못하면 null이다.
 */
export function scanFolder(folder, { recentSince = Infinity } = {}) {
  try {
    let bytes = 0;
    let newest = lstatSync(folder).mtimeMs;
    const pending = [folder];
    while (pending.length > 0 && newest <= recentSince) {
      const current = pending.pop();
      for (const name of readdirSync(current)) {
        const entry = path.join(current, name);
        const stats = lstatSync(entry);
        if (stats.isSymbolicLink()) continue;
        newest = Math.max(newest, stats.mtimeMs);
        if (stats.isDirectory()) pending.push(entry);
        else bytes += stats.size;
      }
    }
    return { bytes, newest };
  } catch {
    return null;
  }
}

/** git이 무시하는지와 추적하는 파일이 있는지다. 답을 얻지 못한 값은 null이다. */
function gitFacts(worktree, relative) {
  // git hook 안에서 불리면 GIT_DIR이 `-C`보다 앞서 다른 저장소를 본다.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^GIT_(?:DIR|WORK_TREE|INDEX_FILE|COMMON_DIR)$/u.test(key)));
  const git = (args) => spawnSync("git", ["-C", worktree, ...args, "--", relative], { encoding: "utf8", env, windowsHide: true });
  const ignore = git(["check-ignore", "--quiet"]).status;
  const files = git(["ls-files", "-z"]);
  return { ignored: ignore === 0 ? true : ignore === 1 ? false : null, tracked: files.status === 0 ? files.stdout.length > 0 : null };
}

const asSearchable = (command) => (process.platform === "win32" ? command.toLowerCase() : command).replaceAll("\\", "/");

/**
 * 그 worktree에서 서버나 빌드가 도는가. `folders`는 같은 폴더의 표기들이다. 작업 폴더가 그 안이거나 명령에 그 경로가 있는 것을 본다.
 * 서버인데 작업 폴더를 읽지 못해 어느 checkout의 것인지 모르면 null이다.
 */
export function isInUse(rows, ...folders) {
  const roots = folders.map((folder) => normalizePath(folder));
  const mentions = roots.map((root) => new RegExp(`${root.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?=[/"'\\s]|$)`, "u"));
  let unknown = false;
  for (const row of rows) {
    if (SHELL_IMAGES.has(imageName(row.name))) continue;
    const command = asSearchable(row.commandLine ?? "");
    const cwd = row.cwd ? normalizePath(row.cwd) : "";
    const isServer = processKind(row) !== null;
    const worksInside = roots.some((root) => cwd === root || cwd.startsWith(`${root}/`));
    if (!worksInside && !mentions.some((pattern) => pattern.test(command))) {
      unknown ||= isServer && !cwd;
      continue;
    }
    // standalone 서버처럼 빌드 결과물 안에서 도는 것은 명령에 폴더 이름이 없다.
    const worksInOutput = roots.some((root) => [".next", "storybook-static"].some((name) => cwd.startsWith(`${root}/apps/web/${name}`)));
    if (isServer || worksInOutput || USES_BUILD_OUTPUT.test(command)) return true;
  }
  return unknown ? null : false;
}

/** 지울지 남길지와 이유다. 넷이 모두 확인된 것만 지운다. null은 "모름"이라 남긴다. */
export function judgeBuildOutput({ newest, ignored, tracked, inUse, now }) {
  const keep = (reason) => ({ action: "keep", reason });
  if (newest === null) return keep("폴더를 다 읽지 못함");
  if (now - newest <= STALE_AFTER_MS) return keep("3일 안에 바뀜");
  if (ignored === null || tracked === null) return keep("git으로 확인하지 못함");
  if (!ignored) return keep("git이 무시하지 않음");
  if (tracked) return keep("추적하는 파일이 있음");
  if (inUse === null) return keep("쓰는 프로세스를 확인하지 못함");
  if (inUse) return keep("이 worktree에서 서버나 빌드가 도는 중");
  return { action: "remove", reason: "3일 넘게 바뀌지 않음" };
}

/** 파일이나 링크 하나를 지운다. 링크는 링크만 떼고, `chmod`는 링크를 따라가므로 파일에만 쓴다. */
function removeEntry(entry, isLink) {
  try {
    unlinkSync(entry);
  } catch (error) {
    if (isLink) rmdirSync(entry);
    else if (error.code === "EPERM" || error.code === "EACCES") {
      chmodSync(entry, 0o666);
      unlinkSync(entry);
    } else throw error;
  }
}

/** 폴더를 지운다. 링크(junction 포함) 안으로는 들어가지 않는다. 못 지운 항목 수를 돌려준다. */
export function removeFolder(folder) {
  let failed = 0;
  try {
    for (const name of readdirSync(folder)) {
      const entry = path.join(folder, name);
      try {
        const stats = lstatSync(entry);
        if (stats.isDirectory()) failed += removeFolder(entry);
        else removeEntry(entry, stats.isSymbolicLink());
      } catch {
        failed += 1;
      }
    }
    rmdirSync(folder);
  } catch {
    failed += 1;
  }
  return failed;
}

export function formatBytes(bytes) {
  return bytes >= 1024 ** 3 ? `${(bytes / 1024 ** 3).toFixed(1)}GB` : `${Math.ceil(bytes / 1024 ** 2)}MB`;
}

/**
 * 오래된 빌드 결과물을 찾아 `apply`면 지운다. 폴더마다 훑고 바로 지워, 훑은 뒤에 바뀔 틈을 줄인다. `say`로 worktree마다 한 줄,
 * 끝에 합계를 말한다. 지우거나 지울 폴더 수와 크기를 돌려준다.
 */
export async function reclaimBuildOutputs({ main, worktrees, apply, say, readTable = readProcessTable, now = Date.now() }) {
  let table = null;
  let tableReadAt = -Infinity;
  const processRows = async () => {
    if (Date.now() - tableReadAt > TABLE_MAX_AGE_MS) {
      table = await readTable().catch(() => null);
      tableReadAt = Date.now();
    }
    return table;
  };
  const total = { count: 0, bytes: 0 };
  const kept = new Map();
  let warned = false;
  for (const { folder, spellings } of worktreeFolders(main, worktrees)) {
    const name = path.basename(folder);
    const chosen = [];
    for (const output of findBuildOutputs(folder)) {
      const relative = `apps/web/${path.basename(output)}`;
      const scan = scanFolder(output, { recentSince: now - STALE_AFTER_MS });
      const isStale = scan !== null && now - scan.newest > STALE_AFTER_MS;
      const facts = { newest: scan?.newest ?? null, ...(isStale ? gitFacts(folder, relative) : { ignored: null, tracked: null }), now };
      let verdict = judgeBuildOutput({ ...facts, inUse: false });
      if (verdict.action === "remove") {
        const rows = await processRows();
        // 읽지 못하고 조용히 남기면 hook의 기록에는 아무것도 없이 하루를 쉰다.
        if (!rows && !warned) say("[reap] 프로세스를 읽지 못해 빌드 결과물을 남겼습니다");
        warned ||= !rows;
        verdict = judgeBuildOutput({ ...facts, inUse: rows && isInUse(rows, ...spellings) });
      }
      if (verdict.action === "keep") {
        kept.set(verdict.reason, (kept.get(verdict.reason) ?? 0) + 1);
        continue;
      }
      if (apply) {
        const failed = removeFolder(output);
        if (existsSync(output)) {
          say(`[reap] 빌드 결과물을 다 지우지 못했습니다: ${name}/${relative} — 항목 ${failed}개`);
          continue;
        }
      }
      chosen.push(`${path.basename(output)} ${formatBytes(scan.bytes)}`);
      total.count += 1;
      total.bytes += scan.bytes;
    }
    if (chosen.length > 0) say(`[reap] 빌드 결과물${apply ? "을 지웠습니다" : "을 지울 예정입니다"}: ${name} — ${chosen.join(", ")}`);
  }
  for (const [reason, count] of kept) say(`[reap] 남김: 빌드 결과물 ${count}개 — ${reason}`);
  if (total.count > 0) say(`[reap] 빌드 결과물 합계: ${apply ? "지운" : "지울"} 폴더 ${total.count}개, ${formatBytes(total.bytes)}`);
  return total;
}
