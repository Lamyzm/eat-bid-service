/**
 * @module 책임: 시험 DB container의 이름 규칙(`eatbid-<task>-<pid>-<ms>`)과 회수 label을 한 곳에서 정하고,
 * 이름에 든 주인 프로세스가 죽은 container를 시험 DB를 띄우기 전에 지운다(#857).
 *
 * 시험은 `--rm`과 `finally`로 자기 container를 지우지만, 강제 종료(heavy-lock 멈춤·시간 초과·세션 중단)에는
 * `finally`가 돌지 않아 container가 몇 시간씩 남는다. Docker에는 주인 프로세스 기준 회수가 없고, 표준인
 * testcontainers Ryuk는 이 PC에서 연결이 불안정하다. 그래서 다음 시험이 앞 시험의 잔해를 치운다.
 * 같은 규칙을 `apps/dataplane/tests/integration/container_reaper.py`가 Python으로 따른다.
 */
import { platform } from "node:os";
import { resolve } from "node:path";

const repositoryRoot = resolve(import.meta.dir, "../../..");

/**
 * 회수 대상임을 container가 직접 밝히는 label이다. 이름 꼴만으로 지우면 같은 꼴의 이름을 우연히 쓴 다른
 * 도구의 container까지 건드리므로, 이 규칙으로 만든 container만 지운다.
 */
export const REAP_LABEL_KEY = "eatbid.reap";
export const REAP_LABEL_VALUE = "owner-pid";
export const REAP_LABEL = `${REAP_LABEL_KEY}=${REAP_LABEL_VALUE}`;

/**
 * pid 재사용을 가를 때 주는 여유다. Linux `ps`의 시작 시각은 초 단위라 진짜 주인도 생성 시각보다 1초 가까이
 * 늦게 보일 수 있다. 몇 초 안에 같은 pid가 다시 쓰이는 일은 드물어 이 여유가 지울 것을 놓치게 하지 않는다.
 */
const PID_REUSE_SLACK_MS = 2_000;

const OWNED_NAME = /^eatbid-.+-(\d+)-(\d{13})$/u;

export async function docker(...args: string[]): Promise<string> {
  const child = Bun.spawn(["docker", ...args], { cwd: repositoryRoot, stdout: "pipe", stderr: "pipe" });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (exitCode !== 0) throw new Error(`docker ${args[0]} failed: ${stderr.trim()}`);
  return stdout.trim();
}

/** 이 프로세스가 지금 띄울 시험 DB의 이름이다. pid와 생성 시각(ms)이 이름에 들어가야 다음 실행이 주인을 가린다. */
export function testContainerName(task: string, now: () => number = Date.now): string {
  return `eatbid-${task}-${process.pid}-${now()}`;
}

export interface OwnedContainer {
  readonly name: string;
  readonly ownerPid: number;
  readonly createdAtMs: number;
}

export function parseOwnedContainerName(name: string): OwnedContainer | undefined {
  const match = OWNED_NAME.exec(name);
  if (!match) return undefined;
  return { name, ownerPid: Number(match[1]), createdAtMs: Number(match[2]) };
}

/**
 * `process.kill(pid, 0)`은 신호를 보내지 않고 존재만 묻는다. Windows의 Node 24·Bun 1.2에서 2026-12-11에
 * 실측했다: 산 자기 프로세스는 통과, 다른 권한의 프로세스(System·lsass)는 EPERM, 끝난 pid는 ESRCH.
 * 지워도 되는 것은 "없다"가 확실한 ESRCH뿐이고 EPERM을 포함한 나머지는 살아 있다고 본다.
 */
export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

async function capture(command: string[]): Promise<string | undefined> {
  try {
    const child = Bun.spawn(command, { stdout: "pipe", stderr: "ignore" });
    const [stdout] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    return stdout;
  } catch {
    return undefined;
  }
}

/**
 * 산 pid들의 시작 시각(epoch ms)이다. 모르는 pid는 결과에서 빠지고, 빠진 pid의 container는 지우지 않는다.
 * Windows는 `Get-Process`(같은 사용자 프로세스면 StartTime을 준다), 그 밖은 `ps -o etimes=`를 쓴다.
 */
export async function processStartTimes(pids: readonly number[]): Promise<Map<number, number>> {
  const times = new Map<number, number>();
  if (pids.length === 0) return times;
  if (platform() === "win32") {
    const script =
      `Get-Process -Id ${pids.join(",")} -ErrorAction SilentlyContinue | ForEach-Object { ` +
      `if ($_.StartTime) { '{0} {1}' -f $_.Id, ([DateTimeOffset]$_.StartTime).ToUnixTimeMilliseconds() } }`;
    const output = await capture(["powershell", "-NoProfile", "-NonInteractive", "-Command", script]);
    for (const line of (output ?? "").split(/\r?\n/u)) {
      const [pid, startedAt] = line.trim().split(" ").map(Number);
      if (Number.isInteger(pid) && Number.isFinite(startedAt)) times.set(pid as number, startedAt as number);
    }
    return times;
  }
  const now = Date.now();
  const output = await capture(["ps", "-o", "pid=,etimes=", "-p", pids.join(",")]);
  for (const line of (output ?? "").split(/\r?\n/u)) {
    const [pid, elapsedSeconds] = line.trim().split(/\s+/u).map(Number);
    if (Number.isInteger(pid) && Number.isFinite(elapsedSeconds)) {
      times.set(pid as number, now - (elapsedSeconds as number) * 1000);
    }
  }
  return times;
}

export interface OrphanVerdict {
  readonly container: OwnedContainer;
  readonly reason: "owner-exited" | "owner-pid-reused";
}

export interface OrphanProbe {
  readonly selfPid: number;
  readonly isAlive: (pid: number) => boolean;
  readonly startTimes: (pids: readonly number[]) => Promise<Map<number, number>>;
}

/**
 * 지울 container만 고른다. 자기 pid의 container, 산 주인의 container, 시작 시각을 모르는 산 pid의
 * container는 남긴다. 산 pid가 container보다 나중에 시작했으면 그 pid는 주인이 아니라 재사용된 번호다.
 */
export async function selectOrphans(names: readonly string[], probe: OrphanProbe): Promise<OrphanVerdict[]> {
  const owned = names
    .map(parseOwnedContainerName)
    .filter((container): container is OwnedContainer => container !== undefined && container.ownerPid !== probe.selfPid);
  const verdicts: OrphanVerdict[] = [];
  const living: OwnedContainer[] = [];
  for (const container of owned) {
    if (probe.isAlive(container.ownerPid)) living.push(container);
    else verdicts.push({ container, reason: "owner-exited" });
  }
  const startTimes = await probe.startTimes([...new Set(living.map((container) => container.ownerPid))]);
  for (const container of living) {
    const startedAt = startTimes.get(container.ownerPid);
    if (startedAt !== undefined && startedAt > container.createdAtMs + PID_REUSE_SLACK_MS) {
      verdicts.push({ container, reason: "owner-pid-reused" });
    }
  }
  return verdicts;
}

const REASON_TEXT: Record<OrphanVerdict["reason"], string> = {
  "owner-exited": "주인 프로세스가 끝남",
  "owner-pid-reused": "주인 pid를 다른 프로세스가 다시 씀",
};

/** 회수 label을 단 container 가운데 주인이 죽은 것을 지우고, 지운 이름을 표준 오류에 남긴다. */
export async function reapOrphanTestContainers(
  probe: OrphanProbe = { selfPid: process.pid, isAlive: isProcessAlive, startTimes: processStartTimes },
): Promise<string[]> {
  const listed = await docker("ps", "--all", "--filter", `label=${REAP_LABEL}`, "--format", "{{.Names}}");
  const orphans = await selectOrphans(listed ? listed.split(/\r?\n/u) : [], probe);
  const removed: string[] = [];
  for (const { container, reason } of orphans) {
    // 지우는 사이 `--rm`이 먼저 지웠을 수 있다. 없는 container는 이미 회수된 것이다.
    await docker("rm", "--force", "--volumes", container.name).catch(() => undefined);
    process.stderr.write(`[reap] 시험 DB container를 지웠습니다: ${container.name} (${REASON_TEXT[reason]}, pid ${container.ownerPid})\n`);
    removed.push(container.name);
  }
  return removed;
}

let reaping: Promise<string[]> | undefined;

/**
 * 한 시험 프로세스에서 한 번만 회수한다. 시험 DB를 여러 번 띄우는 파일도 회수 비용(Windows에서 PowerShell
 * 한 번, 약 1~2초)을 한 번만 낸다. 회수 실패는 시험을 막지 않는다 — 회수는 청소이지 시험의 전제가 아니다.
 */
export function reapOrphanTestContainersOnce(): Promise<string[]> {
  reaping ??= reapOrphanTestContainers().catch((error: unknown) => {
    process.stderr.write(`[reap] 시험 DB container 회수를 건너뜁니다: ${String(error)}\n`);
    return [];
  });
  return reaping;
}
