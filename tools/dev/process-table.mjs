/**
 * @module 책임: 이 컴퓨터의 프로세스를 PID·부모·생성 시각·작업 폴더·띄운 Claude 세션으로 읽는다(#1283). 무엇을 끌지는
 * 정하지 않고 읽기만 한다 — 판정은 session-processes.mjs가, 잠금 주인의 생존은 heavy-lock.mjs가 한다.
 *
 * 띄운 세션은 환경 변수로 안다. Claude Code는 Bash·PowerShell 도구와 hook이 띄운 프로세스에 `CLAUDE_PID`를 넣고 자식이
 * 물려받는다. Windows는 중간 셸이 끝나면 부모 사슬이 끊겨 부모 PID만으로는 주인을 찾지 못한다. MCP 서버와 사용자가 터미널에서
 * 띄운 것에는 이 값이 없다. 값이 없는 것과 환경 변수를 읽지 못한 것은 `environmentRead`로 구분한다.
 */
import { execFile, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, readlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/**
 * `pnpm heavy`가 감싼 명령에 넘기는 잠금 토큰이다. 안에서 다시 `pnpm heavy`를 불러도 자기 잠금을 기다리지 않게 하고, 감싸개가 끊긴 뒤
 * 남은 명령을 찾는 데 쓴다. process-table.ps1도 같은 이름을 읽는다.
 */
export const HEAVY_TOKEN_VARIABLE = "EATBID_HEAVY_LOCK";

const SCRIPT = fileURLToPath(new URL("./process-table.ps1", import.meta.url));

/** 개발 서버·시험·브라우저를 띄우는 실행기다. 이 밖의 프로그램은 작업 폴더도 환경 변수도 읽지 않는다. */
export const RUNNER_IMAGES = ["node", "bun", "bunx", "pnpm", "python", "uv", "cmd", "bash", "sh", "dash", "chrome", "chrome-headless-shell", "headless_shell"];

/** 이미지 이름에서 `.exe`와 python의 판 번호를 떼고 소문자로 맞춘다. */
export function imageName(name) {
  return String(name ?? "").toLowerCase().replace(/\.exe$/u, "").replace(/^python[\d.]+$/u, "python");
}

const POWERSHELL_FLAGS = ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass"];

async function windowsTable(timeout) {
  // 사용자의 Chrome은 chrome.exe라는 이름이 시험 브라우저와 같다. 이름으로는 읽지 않고 ps1이 ms-playwright 경로만 더한다.
  const images = RUNNER_IMAGES.filter((image) => image !== "chrome").map((image) => `${image}.exe`).join(",");
  const { stdout } = await promisify(execFile)("powershell.exe", [...POWERSHELL_FLAGS, "-File", SCRIPT, "-ReadImages", images], {
    encoding: "utf8",
    windowsHide: true,
    timeout,
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(stdout);
}

const quietly = (read) => {
  try {
    return read();
  } catch {
    return null;
  }
};

function linuxProcess(pid, bootTime) {
  const stat = quietly(() => readFileSync(`/proc/${pid}/stat`, "utf8"));
  if (!stat) return null;
  // 이름에 빈칸과 괄호가 들 수 있어 마지막 `)` 뒤부터 나눈다. 생성 시각의 단위는 모든 Linux 구조에서 1/100초다.
  const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
  const environment = quietly(() => readFileSync(`/proc/${pid}/environ`, "utf8"))?.split("\0") ?? null;
  const executablePath = quietly(() => readlinkSync(`/proc/${pid}/exe`));
  const variable = (key) => environment?.find((pair) => pair.startsWith(`${key}=`))?.slice(key.length + 1) ?? null;
  return {
    pid,
    parentPid: Number(fields[1]),
    // stat의 이름은 스레드 이름이라 Node가 `MainThread`로 바꿔 놓는다. 실행 파일 이름을 먼저 쓴다.
    name: executablePath ? path.posix.basename(executablePath) : stat.slice(stat.indexOf("(") + 1, stat.lastIndexOf(")")),
    startedAt: bootTime + Number(fields[19]) * 10,
    commandLine: quietly(() => readFileSync(`/proc/${pid}/cmdline`, "utf8"))?.split("\0").join(" ").trim() || null,
    executablePath,
    cwd: quietly(() => readlinkSync(`/proc/${pid}/cwd`)),
    environmentRead: environment !== null,
    sessionId: variable("CLAUDE_CODE_SESSION_ID"),
    claudePid: Number(variable("CLAUDE_PID")) || null,
    heavyToken: variable(HEAVY_TOKEN_VARIABLE) || null,
  };
}

const linuxBootTime = () => Number(/^btime (\d+)$/mu.exec(readFileSync("/proc/stat", "utf8"))[1]) * 1000;

function linuxTable() {
  const bootTime = linuxBootTime();
  return readdirSync("/proc").filter((entry) => /^\d+$/u.test(entry)).map((entry) => linuxProcess(Number(entry), bootTime)).filter(Boolean);
}

/** 모든 프로세스다. 읽을 줄 모르는 운영체제(macOS)에서는 던지고, 부르는 쪽은 아무것도 끄지 않는다. */
export async function readProcessTable({ platform = process.platform, timeout = 30_000 } = {}) {
  if (platform === "win32") return windowsTable(timeout);
  if (platform === "linux") return linuxTable();
  throw new Error(`${platform}의 프로세스 목록은 읽지 않습니다`);
}

/** 한 프로세스의 생성 시각(epoch ms)이다. 없거나 읽지 못하면 null이다 — "모름"을 "죽음"으로 읽지 않는다. */
export function processStartedAt(pid, { platform = process.platform } = {}) {
  if (platform === "linux") return quietly(() => linuxProcess(pid, linuxBootTime()))?.startedAt ?? null;
  if (platform !== "win32") return null;
  const script = `[long]((Get-Process -Id ${Number(pid)}).StartTime.ToUniversalTime() - [DateTime]::new(1970,1,1,0,0,0,[DateTimeKind]::Utc)).TotalMilliseconds`;
  const result = spawnSync("powershell.exe", [...POWERSHELL_FLAGS, "-Command", script], { encoding: "utf8", windowsHide: true, timeout: 15_000 });
  const value = Number(String(result.stdout ?? "").trim());
  return result.status === 0 && value > 0 ? value : null;
}

/** 그 PID의 프로세스가 있는가. 권한이 없어 신호를 못 보내는 것(EPERM)도 있는 것이다. */
export function processExists(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code !== "ESRCH";
  }
}
