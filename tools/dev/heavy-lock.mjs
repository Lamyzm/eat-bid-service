/**
 * @module 책임: 무거운 명령(전체 시험·브라우저 시험·빌드)을 이 컴퓨터에서 한 번에 하나만 돌리는 잠금의 획득·대기·해제 규칙과 기다리는 순서를 소유한다(#1283, #1418).
 *
 * 잠금은 git 공통 디렉터리에 파일 하나로 둔다. worktree가 몇 개든 한 clone은 같은 자리를 본다. 주인이 잠금을 풀지 못하고
 * 죽는 일(강제 종료, 시간 초과)이 흔해서 PID와 생성 시각을 함께 적는다. PID만 보면 Windows가 재사용한 번호를 산 주인으로
 * 읽어 모두가 끝없이 기다린다.
 *
 * 기다리는 명령은 잠금 옆에 대기표를 하나씩 두고, 맨 앞만 잠금을 만들어 본다. 둘이 함께 돌지 않게 하는 것은 잠금 파일 하나이고
 * 대기표는 순서만 정한다. 그래서 대기표를 모르는 옛 가지의 판과 섞이거나, 대기표를 두지 못하거나, 맨 앞이 멈춰도 순서만 어긋난다.
 */
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from "node:fs";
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
/** 맨 앞이 잠금을 보는 간격이다. 옛 판은 기다리는 명령 모두가 1초마다 잡아 본다. 같은 1초면 맨 앞이 계속 밀리고, 더 줄이면 옛 판이 밀린다. */
const FRONT_POLL_MS = 500;
/** 잠금이 이만큼 계속 비어 있으면 맨 앞이 멈춘 것이다. 뒤에서도 잡아 본다. 맨 앞이 정상이면 1초 안에 잡는다. */
const STALLED_FRONT_MS = 10_000;

export const heavyLockPath = (commonDirectory) => path.join(commonDirectory, "eatbid", "heavy-lock.json");
export const heavyQueuePath = (file) => path.join(path.dirname(file), "heavy-queue");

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

/** 잠금이나 대기표를 적은 프로세스가 살아 있는지 답하는 함수를 만든다. 생성 시각을 모르면 살아 있다고 본다. */
export function createAliveCheck({ exists = processExists, startedAt = processStartedAt, now = Date.now } = {}) {
  const checked = new Map();
  return ({ token, pid, processStartedAt: recorded }) => {
    if (!exists(pid)) return false;
    if (now() - (checked.get(token) ?? -Infinity) < START_RECHECK_MS) return true;
    const actual = startedAt(pid);
    if (actual !== null && Number.isFinite(recorded) && Math.abs(actual - recorded) > START_TOLERANCE_MS) return false;
    checked.set(token, now());
    return true;
  };
}

/**
 * 잠금을 아직 쓰고 있는 PID를 답하는 함수를 만든다. 비어 있으면 주인이 죽었다. 생성 시각을 모르면 살아 있다고 본다. 잘못
 * 넘겨받으면 무거운 명령 둘이 함께 돌지만, 잘못 기다리면 마감 시각에 이유를 말하고 끝난다.
 *
 * 감싸개만 강제로 끊기면 명령은 계속 돈다. 그래서 감싸개가 죽었으면 잠금의 토큰을 물려받은 프로세스가 남아 있는지도 본다.
 * 자식 PID를 적어 두는 것으로는 모자라다 — Windows는 감싸개가 끊길 때 중간의 cmd.exe만 함께 끝내고 그 아래는 남긴다.
 */
export function createOwnerProbe({ exists = processExists, startedAt = processStartedAt, readTable = readProcessTable, now = Date.now } = {}) {
  const isWrapperAlive = createAliveCheck({ exists, startedAt, now });
  const survivors = new Map();
  return async (owner) => {
    if (isWrapperAlive(owner)) return [owner.pid];
    // 표를 읽는 데 몇 초가 들어, 찾은 PID가 남아 있는 동안은 다시 읽지 않는다.
    const known = survivors.get(owner.token);
    const remaining = known && now() - known.at < START_RECHECK_MS ? known.pids.filter((pid) => exists(pid)) : [];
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

function removeTicket(file) {
  try {
    unlinkSync(file);
  } catch {
    // 못 지워도 두고 간다. 주인이 끝나면 뒤에서 기다리는 쪽이 떠난 것으로 보고 치운다.
  }
}

/**
 * 대기표를 온 순서로 읽는다. 이름이 `온 시각-토큰.json`이라 이름 순서가 온 순서다. 내용을 못 읽은 것은 `pid`가 없고, 그 가운데
 * 다른 프로그램이 쥐고 있어 지금 열 수 없는 것은 `locked`다.
 */
function readTickets(file) {
  const queue = heavyQueuePath(file);
  let names;
  try {
    names = readdirSync(queue);
  } catch {
    return [];
  }
  return names.filter((name) => /^\d{13}-.+\.json$/u.test(name)).sort().flatMap((name) => {
    const ticket = { file: path.join(queue, name), arrivedAt: Number(name.slice(0, 13)) };
    try {
      return [{ ...JSON.parse(readFileSync(ticket.file, "utf8")), ...ticket }];
    } catch (error) {
      return error.code === "ENOENT" ? [] : [{ ...ticket, locked: Boolean(error.code) }];
    }
  });
}

/** 생성 시각을 묻지 않고도 떠난 것을 아는 대기표다. 마감이 지난 것도 떠난 것이다. */
function hasLeft({ pid, deadline, arrivedAt, locked }) {
  if (!Number.isInteger(pid)) return !locked && Date.now() - arrivedAt > UNREADABLE_GRACE_MS;
  return !processExists(pid) || (Number.isFinite(deadline) && Date.now() > deadline);
}

/** 대기표를 기다리는 것과 떠난 것으로 나눈다. 생성 시각은 하나를 묻는 데 0.5초쯤 들어 맨 앞만 묻는다. 뒤의 것은 맨 앞이 됐을 때 묻는다. */
function sortTickets(tickets, isAlive) {
  const waiting = [];
  const left = [];
  for (const ticket of tickets) {
    const isReusedPid = () => waiting.length === 0 && Number.isInteger(ticket.pid) && !isAlive(ticket);
    (hasLeft(ticket) || isReusedPid() ? left : waiting).push(ticket);
  }
  return { waiting, left };
}

/** 내 앞에서 기다리는 대기표다. 비어 있으면 내가 맨 앞이다. 떠난 것은 치운다. */
function ticketsAhead(file, own, isAlive) {
  const { waiting, left } = sortTickets(readTickets(file).filter((ticket) => path.basename(ticket.file) < path.basename(own)), isAlive);
  for (const ticket of left) removeTicket(ticket.file);
  return waiting;
}

/** 지금 기다리는 명령을 온 순서로 답한다. 현황을 보이는 용도라 아무것도 치우지 않는다. */
export function readHeavyQueue(file, isAlive = createAliveCheck()) {
  return sortTickets(readTickets(file), isAlive).waiting.filter(({ pid }) => Number.isInteger(pid));
}

/** 마감 시각까지 잠금을 못 잡았다. `owner`는 마지막으로 본 주인(비었거나 내용을 못 읽었으면 null), `ahead`는 앞에서 기다리던 명령 수다. */
export class HeavyLockTimeout extends Error {
  constructor(owner, ahead) {
    super("무거운 명령 잠금을 마감 시각까지 잡지 못했습니다");
    this.owner = owner;
    this.ahead = ahead;
  }
}

/**
 * 온 순서대로 잠금을 잡는다. 살아 있는 주인이 있으면 `onWait(owner, ahead)`로 주인과 앞에서 기다리는 명령 수를 알리고
 * `deadline`(epoch ms)까지 기다린다. 맨 앞에서 기다릴 때 알리는 주인에는 지금 잠금을 쓰고 있는 프로세스(`pids`)가 있다.
 * 돌려준 `release`는 자기 잠금일 때만 지우므로 여러 번 불러도 된다.
 */
export async function acquireHeavyLock({ file, description, deadline, ...options }) {
  const arrivedAt = Date.now();
  const self = { token: randomUUID(), pid: process.pid, processStartedAt: Math.round(arrivedAt - process.uptime() * 1000) };
  const ticket = path.join(heavyQueuePath(file), `${arrivedAt}-${self.token}.json`);
  const leave = () => removeTicket(ticket);
  mkdirSync(path.dirname(file), { recursive: true });
  process.on("exit", leave);
  try {
    mkdirSync(path.dirname(ticket), { recursive: true });
    writeFileSync(ticket, `${JSON.stringify({ ...self, arrivedAt, deadline, ...description })}\n`, { flag: "wx" });
  } catch {
    // 대기표를 못 두면 차례를 못 지킬 뿐이다. 명령을 막지 않는다. 폴더에 아예 쓸 수 없으면 잠금을 만들 때 까닭을 말한다.
  }
  try {
    return await waitForTurn({ file, ticket, self, description, deadline, ...options });
  } finally {
    // 잠금을 만든 뒤에 지운다. 먼저 지우면 그 사이 다음 명령이 자기를 맨 앞으로 본다.
    process.off("exit", leave);
    leave();
  }
}

async function waitForTurn({
  file,
  ticket,
  self,
  description,
  deadline,
  pollMs = 1_000,
  onWait = () => {},
  onReclaim = () => {},
  holdersOf = createOwnerProbe(),
  isAlive = createAliveCheck(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  create = createExclusively,
}) {
  let blockedSince = null;
  let freeSince = null;
  for (;;) {
    const ahead = ticketsAhead(file, ticket, isAlive);
    const mayTry = ahead.length === 0 || (freeSince !== null && Date.now() - freeSince >= STALLED_FRONT_MS);
    const failure = mayTry ? create(file, `${JSON.stringify({ ...self, acquiredAt: Date.now(), ...description })}\n`) : "아직 차례가 아님";
    if (failure === null) {
      return {
        token: self.token,
        release() {
          const current = readHeavyLock(file);
          if (current.state === "held" && current.owner.token === self.token) removeQuietly(file);
        },
      };
    }

    const current = readHeavyLock(file);
    freeSince = current.state === "free" ? (freeSince ?? Date.now()) : null;
    if (!mayTry || failure === "EEXIST" || current.state !== "free") blockedSince = null;
    else if (Date.now() - (blockedSince ??= Date.now()) >= UNWRITABLE_AFTER_MS) throw new Error(`잠금 파일을 만들 수 없습니다(${failure}): ${file}`);
    let owner = current.state === "held" ? current.owner : null;
    // 죽은 주인의 잠금은 잡아 볼 차례인 쪽이 치운다. 뒤에서도 물으면 기다리는 명령마다 프로세스 목록을 읽게 된다.
    if (mayTry && owner) owner = { ...owner, pids: await holdersOf(owner) };
    const abandoned = mayTry && (owner ? owner.pids.length === 0 : current.state === "unreadable" && current.raw !== null && current.ageMs > UNREADABLE_GRACE_MS);
    // 방금 잠금을 잡은 명령의 대기표가 아직 남아 있을 수 있다.
    const waitingAhead = ahead.filter(({ token }) => !owner || token !== owner.token).length;
    if (abandoned) {
      onReclaim(owner);
      removeAbandoned(file, current.raw);
    } else if (current.state !== "free") {
      onWait(owner, waitingAhead);
    }
    if (Date.now() >= deadline) throw new HeavyLockTimeout(owner, waitingAhead);
    // 치웠거나 막 풀린 자리는 바로 다시 잡아 본다. 그때도 짧게 쉬어 권한 오류가 이어질 때 쉬지 않고 돌지 않게 한다.
    const pause = !mayTry ? pollMs : abandoned || current.state === "free" ? 50 : Math.min(pollMs, FRONT_POLL_MS);
    await sleep(Math.max(1, Math.min(pause, deadline - Date.now())));
  }
}

export const clockTime = (at) => new Date(at).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

const placeOf = ({ branch, worktree }) => branch || worktree || "알 수 없는 가지";
const since = (at, now) => `${clockTime(at)}부터 ${Math.max(0, Math.round((now - at) / 60_000))}분째`;

/** 잠금 주인을 한 줄로 말한다. 기다리는 쪽의 안내와 세션 시작 현황이 같은 꼴을 쓴다. */
export function describeOwner(owner, now = Date.now()) {
  if (!owner) return "주인을 아직 읽을 수 없습니다";
  const pids = owner.pids?.length > 0 ? owner.pids : [owner.pid];
  return `${placeOf(owner)}에서 \`${owner.command}\` 실행 중 — PID ${pids.slice(0, 3).join("·")}${pids.length > 3 ? ` 외 ${pids.length - 3}` : ""}, ${since(owner.acquiredAt, now)}`;
}

/** 기다리는 명령을 한 줄로 말한다. */
export const describeTicket = (ticket, now = Date.now()) => `${placeOf(ticket)}에서 \`${ticket.command}\` — PID ${ticket.pid}, ${since(ticket.arrivedAt, now)} 기다림`;
