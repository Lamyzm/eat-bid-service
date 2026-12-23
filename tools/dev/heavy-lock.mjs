/**
 * @module 책임: 무거운 명령(전체 시험·브라우저 시험·빌드)을 이 컴퓨터에서 한 번에 하나만 돌리는 잠금의 획득·대기·해제 규칙을 소유한다(#1283).
 *
 * 잠금은 git 공통 디렉터리에 파일 하나로 둔다. worktree가 몇 개든 한 clone은 같은 자리를 본다. 주인이 잠금을 풀지 못하고
 * 죽는 일(강제 종료, 시간 초과)이 흔해서 PID와 생성 시각을 함께 적는다. PID만 보면 Windows가 재사용한 번호를 산 주인으로
 * 읽어 모두가 끝없이 기다린다.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";

import { processExists, processStartedAt, readProcessTable } from "./process-table.mjs";
import { workingProcesses } from "./session-processes.mjs";

/** 잠금 파일을 만든 직후에는 내용이 비어 보일 수 있다. 이보다 오래 읽히지 않으면 쓰다가 죽은 것이다. */
const UNREADABLE_GRACE_MS = 10_000;
/** 같은 프로세스의 생성 시각을 두 방법으로 읽을 때 생기는 차이를 허용한다(실측 0.05초). */
const START_TOLERANCE_MS = 5_000;
/** 파일이 없는데도 만들지 못하는 상태가 이만큼 이어지면 쓸 수 없는 폴더다. 지우는 중인 파일은 이보다 빨리 사라진다. */
const UNWRITABLE_AFTER_MS = 5_000;
/** 생성 시각 조회는 PowerShell을 띄워 0.5초쯤 든다. 기다리는 동안 매번 묻지 않는다. */
const START_RECHECK_MS = 60_000;

export const heavyLockPath = (commonDirectory) => path.join(commonDirectory, "eatbid", "heavy-lock.json");

/** 지금 잠금을 읽는다. `free`는 파일이 없음, `unreadable`은 있는데 내용을 못 읽음이다. */
export function readHeavyLock(file) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { state: "free" };
    return { state: "unreadable", raw: null, ageMs: 0 };
  }
  try {
    const owner = JSON.parse(raw);
    if (typeof owner.token === "string" && Number.isInteger(owner.pid)) return { state: "held", raw, owner };
  } catch {
    // 아래에서 나이로 판정한다.
  }
  try {
    return { state: "unreadable", raw, ageMs: Date.now() - statSync(file).mtimeMs };
  } catch {
    return { state: "free" };
  }
}

/**
 * 잠금을 아직 쓰고 있는 PID를 답하는 함수를 만든다. 비어 있으면 주인이 죽었다. 생성 시각을 모르면 살아 있다고 본다. 잘못
 * 넘겨받으면 무거운 명령 둘이 함께 돌지만, 잘못 기다리면 마감 시각에 이유를 말하고 끝난다.
 *
 * 감싸개만 강제로 끊기면 명령은 계속 돈다. 그래서 감싸개가 죽었으면 잠금의 토큰을 물려받은 프로세스가 남아 있는지도 본다.
 * 자식 PID를 적어 두는 것으로는 모자라다 — Windows는 감싸개가 끊길 때 중간의 cmd.exe만 함께 끝내고 그 아래는 남긴다.
 */
export function createOwnerProbe({ exists = processExists, startedAt = processStartedAt, readTable = readProcessTable, now = Date.now } = {}) {
  const checked = new Map();
  const survivors = new Map();
  const isRecent = (at) => at !== undefined && now() - at < START_RECHECK_MS;
  const isWrapperAlive = (owner) => {
    if (!exists(owner.pid)) return false;
    if (isRecent(checked.get(owner.token))) return true;
    const actual = startedAt(owner.pid);
    if (actual !== null && Number.isFinite(owner.processStartedAt) && Math.abs(actual - owner.processStartedAt) > START_TOLERANCE_MS) return false;
    checked.set(owner.token, now());
    return true;
  };
  return async (owner) => {
    if (isWrapperAlive(owner)) return [owner.pid];
    // 표를 읽는 데 몇 초가 들어, 찾은 PID가 남아 있는 동안은 다시 읽지 않는다.
    const known = survivors.get(owner.token);
    const remaining = isRecent(known?.at) ? known.pids.filter((pid) => exists(pid)) : [];
    if (remaining.length > 0) return remaining;
    const rows = await readTable().catch(() => []);
    const pids = workingProcesses(rows).filter(({ heavyToken }) => heavyToken === owner.token).map(({ pid }) => pid);
    survivors.set(owner.token, { at: now(), pids });
    return pids;
  };
}

/** 배타 생성이다. 만들었으면 null, 못 만들었으면 오류 코드다. Windows는 지우는 중인 파일에도 EPERM·EBUSY를 낸다. */
function createExclusively(file, content) {
  try {
    writeFileSync(file, content, { flag: "wx" });
    return null;
  } catch (error) {
    if (["EEXIST", "EPERM", "EACCES", "EBUSY"].includes(error.code)) return error.code;
    throw error;
  }
}

function removeQuietly(file) {
  try {
    unlinkSync(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
}

/**
 * 죽은 주인의 잠금을 치운다. 기다리던 둘이 함께 "죽었다"고 읽으면, 하나가 치우고 새로 잡은 잠금을 다른 하나가 또 지울 수
 * 있다. 그래서 치우는 동안만 쓰는 작은 잠금 안에서 내용을 다시 읽어 그대로일 때만 지운다.
 */
function removeAbandoned(file, raw) {
  const guard = `${file}.reclaim`;
  if (createExclusively(guard, String(process.pid)) !== null) {
    try {
      if (Date.now() - statSync(guard).mtimeMs > 30_000) removeQuietly(guard);
    } catch {
      // 방금 풀렸다. 다음 차례에 다시 본다.
    }
    return;
  }
  try {
    if (readFileSync(file, "utf8") === raw) removeQuietly(file);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  } finally {
    removeQuietly(guard);
  }
}

/** 마감 시각까지 잠금을 못 잡았다. `owner`는 마지막으로 본 주인이다(내용을 못 읽었으면 null). */
export class HeavyLockTimeout extends Error {
  constructor(owner) {
    super("무거운 명령 잠금을 마감 시각까지 잡지 못했습니다");
    this.owner = owner;
  }
}

/**
 * 잠금을 잡는다. 살아 있는 주인이 있으면 `onWait(owner)`로 알리고 `deadline`(epoch ms)까지 기다린다. 알리는 주인의 `pids`는
 * 지금 잠금을 쓰고 있는 프로세스다.
 * 돌려준 `release`는 자기 잠금일 때만 지우므로 여러 번 불러도 된다.
 */
export async function acquireHeavyLock({
  file,
  description,
  deadline,
  pollMs = 1_000,
  onWait = () => {},
  onReclaim = () => {},
  holdersOf = createOwnerProbe(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  create = createExclusively,
}) {
  mkdirSync(path.dirname(file), { recursive: true });
  const token = randomUUID();
  let blockedSince = null;
  for (;;) {
    const content = `${JSON.stringify({
      token,
      pid: process.pid,
      processStartedAt: Math.round(Date.now() - process.uptime() * 1000),
      acquiredAt: Date.now(),
      ...description,
    })}\n`;
    const failure = create(file, content);
    if (failure === null) {
      return {
        token,
        release() {
          const current = readHeavyLock(file);
          if (current.state === "held" && current.owner.token === token) removeQuietly(file);
        },
      };
    }

    const current = readHeavyLock(file);
    if (failure === "EEXIST" || current.state !== "free") blockedSince = null;
    else if (Date.now() - (blockedSince ??= Date.now()) >= UNWRITABLE_AFTER_MS) throw new Error(`잠금 파일을 만들 수 없습니다(${failure}): ${file}`);
    const owner = current.state === "held" ? { ...current.owner, pids: await holdersOf(current.owner) } : null;
    const abandoned = owner ? owner.pids.length === 0 : current.state === "unreadable" && current.raw !== null && current.ageMs > UNREADABLE_GRACE_MS;
    if (abandoned) {
      onReclaim(owner);
      removeAbandoned(file, current.raw);
    } else if (current.state !== "free") {
      onWait(owner);
    }
    if (Date.now() >= deadline) throw new HeavyLockTimeout(owner);
    // 치웠거나 막 풀린 자리는 바로 다시 잡아 본다. 그때도 짧게 쉬어 권한 오류가 이어질 때 쉬지 않고 돌지 않게 한다.
    await sleep(Math.max(1, Math.min(abandoned || current.state === "free" ? 50 : pollMs, deadline - Date.now())));
  }
}

export const clockTime = (at) => new Date(at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** 잠금 주인을 한 줄로 말한다. 기다리는 쪽의 안내와 세션 시작 현황이 같은 꼴을 쓴다. */
export function describeOwner(owner, now = Date.now()) {
  if (!owner) return "주인을 아직 읽을 수 없습니다";
  const minutes = Math.max(0, Math.round((now - owner.acquiredAt) / 60_000));
  const pids = owner.pids?.length > 0 ? owner.pids : [owner.pid];
  return `${owner.branch || owner.worktree || "알 수 없는 가지"}에서 \`${owner.command}\` 실행 중 — PID ${pids.slice(0, 3).join("·")}${pids.length > 3 ? ` 외 ${pids.length - 3}` : ""}, ${clockTime(owner.acquiredAt)}부터 ${minutes}분째`;
}
