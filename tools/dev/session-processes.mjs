/**
 * @module 책임: 끝난 Claude 세션이 이 저장소에 남긴 개발 서버·fixture 서버·시험 브라우저를 고르고 끄는 규칙을 소유한다(#1283).
 *
 * 병렬 세션이 많아 잘못 끄면 남의 일을 망친다. 그래서 다음이 모두 확인된 것만 끈다. 하나라도 모르면 남긴다.
 *  1. 작업 폴더가 이 저장소의 checkout이나 worktree 안이다.
 *  2. Claude 세션이 띄웠고(`CLAUDE_PID`) 그 세션이 죽었다. 표시가 없으면 그 worktree가 저장소에서 사라졌다.
 *  3. 명령이 개발 서버·fixture 서버·시험 브라우저다. 오래 도는 계산은 일부러 남긴 것일 수 있고, 단위 시험은 스스로 끝난다.
 *  4. 위로 올라간 부모가 셸과 실행기뿐이다. 편집기나 터미널 아래에 있으면 사용자의 것이다.
 */
import { normalizePath } from "./reap.mjs";
import { RUNNER_IMAGES, imageName } from "./process-table.mjs";

export const SHELL_IMAGES = new Set(["bash", "sh", "dash", "cmd", "powershell", "pwsh"]);
/** 실행기가 중간에 띄우는 도우미다. 사슬에 있어도 사용자의 프로그램이 아니다. */
const HELPER_IMAGES = new Set([...RUNNER_IMAGES, "powershell", "pwsh", "npm", "npx", "turbo", "esbuild", "env", "timeout", "nohup"]);
/** PID가 재사용된 부모를 진짜 부모로 읽지 않게 생성 시각을 견준다. 표마다 반올림이 달라 조금 봐준다. */
const START_SLACK_MS = 1_000;
/** Linux는 부모가 죽은 프로세스를 init에 맡긴다. 진짜로 띄운 부모가 아니므로 사슬을 여기서 끊는다. */
const ORPHAN_KEEPERS = new Set(["init", "systemd", "launchd"]);

const KINDS = [
  ["시험 브라우저", /ms-playwright|[\\/]playwright(?:-core)?[\\/]|\bplaywright(?:\.cmd|\.js)?["']?\s+test\b/iu],
  ["fixture 서버", /fixture-server\.ts\b/iu],
  ["개발 서버", /\bnext(?:[\\/]dist[\\/]bin[\\/]next)?(?:\.js|\.cmd)?["']?\s+(?:dev|start)\b|[\\/]next[\\/]dist[\\/]server[\\/]lib[\\/]start-server\.js|\s--watch(?:\s|=|$)|tools[\\/]dev[\\/]serve\.mjs|\bpnpm\S*\s(?:.*\s)?dev(?::local)?(?:\s|$)|\bdist[\\/]main\.js\b/iu],
];

/** 개발에 쓰는 오래 도는 프로세스의 종류다. 아니면 null이다. 셸은 명령 글에 다른 명령이 섞여 있어 분류하지 않는다. */
export function processKind(row) {
  const image = imageName(row.name);
  if (SHELL_IMAGES.has(image) || !HELPER_IMAGES.has(image)) return null;
  const text = `${row.executablePath ?? ""} ${row.commandLine ?? ""}`;
  return KINDS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

/**
 * 부모·자식을 PID와 생성 시각으로 잇는다. 부모가 자식보다 늦게 태어났으면 재사용된 번호다. 시각을 읽지 못하면 그 부모가
 * 진짜인지 알 수 없다 — "부모 없음"과 구분하려고 undefined를 낸다.
 */
export function processTree(rows) {
  const byPid = new Map(rows.map((row) => [row.pid, row]));
  const parentOf = (row) => {
    const parent = byPid.get(row.parentPid);
    if (!parent || parent === row || parent.pid === 1 || ORPHAN_KEEPERS.has(imageName(parent.name))) return null;
    if (parent.startedAt === null || row.startedAt === null) return undefined;
    return parent.startedAt <= row.startedAt + START_SLACK_MS ? parent : null;
  };
  const children = new Map();
  for (const row of rows) {
    const parent = parentOf(row);
    if (parent) children.set(parent.pid, [...(children.get(parent.pid) ?? []), row]);
  }
  const ancestorsOf = (row) => {
    const list = [];
    for (let parent = parentOf(row); parent && !list.includes(parent); parent = parentOf(parent)) list.push(parent);
    return list;
  };
  const isLineageKnown = (row) => parentOf([row, ...ancestorsOf(row)].at(-1)) !== undefined;
  return { byPid, ancestorsOf, isLineageKnown, childrenOf: (row) => children.get(row.pid) ?? [] };
}

/**
 * 일을 하고 있는 프로세스만 남긴다. 서버와 서버가 띄운 도우미는 스스로 끝나지 않고, 셸은 자식을 기다릴 뿐이다. 강제로 끊긴
 * 시험이 남긴 서버 하나 때문에 무거운 명령의 잠금이 풀리지 않는 일을 막는다.
 */
export function workingProcesses(rows) {
  const tree = processTree(rows);
  const isServer = (row) => ["개발 서버", "fixture 서버"].includes(processKind(row));
  return rows.filter((row) => !SHELL_IMAGES.has(imageName(row.name)) && ![row, ...tree.ancestorsOf(row)].some(isServer));
}

/** 명령을 받아 끝나는 셸이 아니라 사람이 앉아 있는 셸인가. 인자가 없거나 `/k`·`-NoExit`면 그렇다. */
function isInteractiveShell(row) {
  if (!SHELL_IMAGES.has(imageName(row.name))) return false;
  const text = row.commandLine ?? "";
  if (/\s(?:\/k|-NoExit)\b/iu.test(text)) return true;
  return !/\s(?:-\w*c|\/c|-Command|-EncodedCommand|-File)\b|\.(?:sh|ps1|cmd|bat)\b/iu.test(text);
}

/** 저장소의 어느 checkout 안인지다. 사라진 worktree는 메인 checkout의 `.claude/worktrees/` 아래 이름으로 안다. */
export function checkoutOf(folder, { main, worktrees }) {
  if (!folder) return null;
  const target = normalizePath(folder);
  const inside = (root) => target === root || target.startsWith(`${root}/`);
  const registered = [...worktrees].filter((root) => root !== main && inside(root)).sort((a, b) => b.length - a.length)[0];
  if (registered) return { root: registered, registered: true };
  const removed = new RegExp(`^${main.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&")}/\\.claude/worktrees/[^/]+`, "u").exec(target)?.[0];
  if (removed) return { root: removed, registered: false };
  return inside(main) ? { root: main, registered: true } : null;
}

/**
 * 띄운 세션으로 끌지 남길지를 정한다. 세션을 이어 열면 PID는 바뀌고 세션 ID는 그대로라 둘 다 본다. 세션 목록이나 환경 변수를
 * 읽지 못한 것은 "세션이 없다"가 아니라 "모른다"이므로 남긴다.
 */
function judgeOwner(row, { byPid, liveSessions, registered }) {
  const keep = (reason) => ({ action: "keep", reason });
  if (liveSessions === null) return keep("살아 있는 세션 목록을 읽지 못함");
  if (!row.environmentRead) return keep("띄운 세션을 읽지 못함");
  if (!row.claudePid) return registered ? keep("Claude 세션이 띄운 표시가 없음") : { action: "stop", reason: "worktree가 사라짐" };
  const owner = byPid.get(row.claudePid);
  const isSameOwner = owner && (owner.startedAt === null || row.startedAt === null || owner.startedAt <= row.startedAt + START_SLACK_MS);
  if (isSameOwner || (row.sessionId && liveSessions.has(row.sessionId))) return keep("띄운 세션이 살아 있음");
  return { action: "stop", reason: `띄운 세션이 끝남(PID ${row.claudePid})` };
}

/**
 * 이 저장소의 개발용 프로세스마다 끌지 남길지와 이유를 낸다. 저장소 밖의 것과 종류를 모르는 것은 결과에 넣지 않는다.
 * @returns {{ row: object, kind: string, checkout: string, action: "stop" | "keep", reason: string }[]}
 */
export function judgeSessionProcesses(rows, { main, worktrees, liveSessions, selfPid = process.pid }) {
  const tree = processTree(rows);
  const self = tree.byPid.get(selfPid);
  const own = new Set([selfPid, ...(self ? tree.ancestorsOf(self).map((row) => row.pid) : [])]);
  return rows.flatMap((row) => {
    const kind = processKind(row);
    const checkout = kind && !own.has(row.pid) ? checkoutOf(row.cwd, { main, worktrees }) : null;
    if (!checkout) return [];
    const verdict = (action, reason) => [{ row, kind, checkout: checkout.root, action, reason }];
    const { action, reason } = judgeOwner(row, { byPid: tree.byPid, liveSessions, registered: checkout.registered });
    if (action === "keep") return verdict(action, reason);
    const outsider = tree.ancestorsOf(row).find((parent) => !HELPER_IMAGES.has(imageName(parent.name)) || isInteractiveShell(parent));
    if (outsider) return verdict("keep", `다른 프로그램 아래에서 실행 중(${imageName(outsider.name)})`);
    if (!tree.isLineageKnown(row)) return verdict("keep", "부모 프로세스를 확인하지 못함");
    return verdict(action, reason);
  });
}

/**
 * 끌 것과 그 아래에서 도는 도우미를 부모부터 늘어놓는다. 자식부터 끄면 `bun --watch`나 Playwright가 자식을 다시 띄운다.
 * 도우미가 아닌 자식(서버가 열어 준 사용자 브라우저 등)과 그 아래는 두고 내려가지 않는다.
 */
export function stopOrder(rows, verdicts) {
  const tree = processTree(rows);
  const chosen = new Set();
  const kept = new Set(verdicts.filter(({ action }) => action === "keep").map(({ row }) => row));
  const visit = (row) => {
    if (chosen.has(row) || kept.has(row)) return;
    chosen.add(row);
    for (const child of tree.childrenOf(row)) {
      const image = imageName(child.name);
      const isUserBrowser = image === "chrome" && !/ms-playwright|playwright_/iu.test(`${child.executablePath ?? ""} ${child.commandLine ?? ""}`);
      if (HELPER_IMAGES.has(image) && !isUserBrowser) visit(child);
    }
  };
  const targets = verdicts.filter(({ action }) => action === "stop").map(({ row }) => row);
  for (const row of targets.sort((a, b) => tree.ancestorsOf(a).length - tree.ancestorsOf(b).length)) visit(row);
  return [...chosen];
}

/**
 * 끄기 직전에 표를 다시 읽어 PID와 생성 시각이 그대로인 것만 끈다. 판정과 끄기 사이에 끝난 PID를 다른 프로그램이 물려받을 수 있다.
 * @returns {Promise<{ stopped: object[], skipped: object[] }>}
 */
export async function stopProcesses(targets, { readTable, kill = process.kill, grace = 3_000 }) {
  if (targets.length === 0) return { stopped: [], skipped: [] };
  const readCurrent = async () => new Map((await readTable()).map((row) => [row.pid, row.startedAt]));
  let current = await readCurrent();
  const isSame = (row) => row.startedAt !== null && Math.abs((current.get(row.pid) ?? NaN) - row.startedAt) <= START_SLACK_MS;
  const stopped = [];
  const skipped = targets.filter((row) => !isSame(row));
  const send = (row, signal) => {
    try {
      kill(row.pid, signal);
      return true;
    } catch (error) {
      return error.code === "ESRCH";
    }
  };
  for (const row of targets.filter(isSame)) (send(row, "SIGTERM") ? stopped : skipped).push(row);
  // Windows의 SIGTERM은 바로 끝내는 신호다. Linux는 정리할 시간을 주고 그래도 남은 것만 강제로 끈다.
  if (process.platform !== "win32" && stopped.length > 0) {
    await new Promise((resolve) => setTimeout(resolve, grace));
    current = await readCurrent();
    for (const row of stopped.filter(isSame)) send(row, "SIGKILL");
  }
  return { stopped, skipped };
}
