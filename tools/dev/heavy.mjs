/**
 * @module 책임: 무거운 명령을 잠금을 잡고 낮은 우선순위로 돌리는 CLI(`pnpm heavy -- <명령>`)다. 잠금 규칙은 heavy-lock.mjs가,
 * 무엇이 무거운지는 tools/agent-hooks/heavy-command.mjs가 소유한다(#1283).
 *
 * 기준 저장소는 이 파일이 아니라 부른 자리(cwd)로 정한다. 이 파일이 없는 옛 가지의 worktree에서도 메인 checkout의 것을
 * 부르면 같은 잠금을 잡는다.
 */
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { locateRepository, repositoryContext } from "../agent-workflow/runtime.mjs";
import { HeavyLockTimeout, acquireHeavyLock, clockTime, createOwnerProbe, describeOwner, describeTicket, heavyLockPath, readHeavyLock, readHeavyQueue } from "./heavy-lock.mjs";
import { HEAVY_TOKEN_VARIABLE } from "./process-table.mjs";

const DEFAULT_WAIT_MINUTES = 30;
/** 기다리다 못 잡은 것은 명령의 실패가 아니다. sysexits의 EX_TEMPFAIL(나중에 다시)로 구분한다. */
const EXIT_LOCK_TIMEOUT = 75;
const EXIT_USAGE = 64;

const USAGE = `쓰는 법: pnpm heavy [--wait <분>] -- <명령> [인자...]
  이 컴퓨터에서 무거운 명령을 한 번에 하나만, 낮은 우선순위로 돌립니다. 앞선 명령이 있으면 온 순서대로 ${DEFAULT_WAIT_MINUTES}분까지 기다립니다.
  pnpm heavy --status  지금 누가 쓰고 누가 기다리는지 보기
  셸 문법(&&, |)이 필요하면 명령 전체를 따옴표 하나로 묶으세요: pnpm heavy -- "pnpm build && pnpm test"`;

/** 인자를 읽는다. 옵션은 명령보다 앞에만 온다 — 뒤의 것은 전부 감싼 명령의 것이다. */
export function parseHeavyArguments(args) {
  let waitMinutes = DEFAULT_WAIT_MINUTES;
  let index = 0;
  for (; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--") continue;
    if (argument === "--status") return { mode: "status" };
    if (argument === "--help" || argument === "-h") return { mode: "help" };
    if (argument === "--wait") {
      waitMinutes = Number(args[(index += 1)]);
      if (!(waitMinutes >= 0)) return { mode: "error", message: "--wait 뒤에는 기다릴 분을 숫자로 적으세요." };
      continue;
    }
    if (argument.startsWith("-")) return { mode: "error", message: `모르는 옵션입니다: ${argument}` };
    break;
  }
  const command = args.slice(index);
  if (command.length === 0) return { mode: "error", message: "돌릴 명령이 없습니다." };
  return { mode: "run", waitMinutes, command };
}

const CMD_SAFE_ARGUMENT = /^[\w@+=:,./\\*?[\]{}~#-]+$/u;

/**
 * 자식을 띄울 꼴을 정한다. Windows의 pnpm·npx는 `.cmd`라 cmd.exe를 거쳐야 한다. cmd.exe는 큰따옴표 안에서도 `%`를
 * 변수로 바꾸고 `"`에서 인용을 끝내므로, 그런 인자는 바꿔 적지 않고 거절한다. 빈칸이 든 인자 하나뿐이면 셸 명령 글이다.
 */
export function buildSpawn(command, platform = process.platform) {
  if (command.length === 1 && /\s/u.test(command[0])) return { command: command[0], args: [], shell: true };
  if (platform !== "win32") return { command: command[0], args: command.slice(1), shell: false };
  const line = command.map((argument) => {
    if (CMD_SAFE_ARGUMENT.test(argument)) return argument;
    if (/["%\r\n]/u.test(argument)) throw new Error(`Windows에서 큰따옴표·%·줄바꿈이 든 인자는 넘길 수 없습니다: ${argument.slice(0, 80)}`);
    return `"${argument.replace(/\\+$/u, "$&$&")}"`;
  });
  return { command: line.join(" "), args: [], shell: true };
}

const say = (message) => process.stderr.write(`[heavy] ${message}\n`);
const SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];
const exitCodeOf = (signal) => 128 + (os.constants.signals[signal] ?? 1);
/** 누가 쓰고 앞에 몇이 있는지다. 앞에 기다리는 명령이 있는데 주인이 없으면 잠금이 막 풀린 참이라 주인은 말하지 않는다. */
const describeWait = (owner, ahead) => [
  ...(owner || ahead === 0 ? [`${describeOwner(owner)}.`] : []),
  ...(ahead > 0 ? [`앞에서 ${ahead}개가 기다립니다.`] : []),
].join(" ");

function runChild(command, environment) {
  const plan = buildSpawn(command);
  return new Promise((resolve, reject) => {
    const child = spawn(plan.command, plan.args, { shell: plan.shell, stdio: "inherit", env: environment });
    // Ctrl+C는 같은 콘솔의 자식에게도 간다. 여기서 먼저 끝나면 자식이 도는데 잠금이 풀리므로 자식을 기다린다.
    const forward = (signal) => {
      if (process.platform !== "win32") child.kill(signal);
    };
    for (const signal of SIGNALS) process.on(signal, forward);
    child.on("error", reject);
    child.on("exit", (code, signal) => resolve(code ?? exitCodeOf(signal)));
  });
}

async function main(args) {
  const options = parseHeavyArguments(args);
  if (options.mode === "help") return void process.stdout.write(`${USAGE}\n`);
  if (options.mode === "error") {
    process.stderr.write(`${options.message}\n${USAGE}\n`);
    process.exitCode = EXIT_USAGE;
    return;
  }
  // GitHub Actions는 작업마다 컴퓨터가 따로라 기다릴 상대가 없다. `CI`로 보면 설치 창을 피하려고 로컬에서 붙인 `CI=1`도 잠금을 건너뛴다.
  if (options.mode === "run" && process.env.GITHUB_ACTIONS) {
    process.exitCode = await runChild(options.command, process.env);
    return;
  }

  const { commonDirectory } = locateRepository(process.cwd());
  if (!commonDirectory) throw new Error("git 저장소 안에서 부르세요. 잠금을 저장소마다 하나 둡니다.");
  const file = heavyLockPath(commonDirectory);
  const current = readHeavyLock(file);
  if (options.mode === "status") {
    const pids = current.state === "held" ? await createOwnerProbe()(current.owner) : [];
    process.stdout.write(`${pids.length > 0 ? describeOwner({ ...current.owner, pids }) : "무거운 명령을 쓰는 곳이 없습니다."}\n`);
    const waiting = readHeavyQueue(file).filter(({ token }) => token !== current.owner?.token);
    if (waiting.length > 0) process.stdout.write(`기다리는 명령 ${waiting.length}개(온 순서)\n${waiting.map((ticket, index) => `  ${index + 1}. ${describeTicket(ticket)}\n`).join("")}`);
    return;
  }

  os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL);
  if (current.state === "held" && current.owner.token === process.env[HEAVY_TOKEN_VARIABLE]) {
    process.exitCode = await runChild(options.command, process.env);
    return;
  }

  const { branch, worktreeRoot } = repositoryContext(process.cwd());
  const deadline = Date.now() + options.waitMinutes * 60_000;
  let announced = null;
  // 신호를 받고 그냥 죽으면 대기표가 남는다. `process.exit`를 거쳐야 잠금 쪽이 대기표를 지운다.
  const quit = (signal) => process.exit(exitCodeOf(signal));
  for (const signal of SIGNALS) process.on(signal, quit);
  const lock = await acquireHeavyLock({
    file,
    deadline,
    description: { branch, worktree: path.basename(worktreeRoot), command: options.command.join(" ").slice(0, 200) },
    onWait(owner, ahead) {
      const key = `${owner?.token ?? "unreadable"} ${ahead}`;
      if (announced === key) return;
      announced = key;
      say(`${describeWait(owner, ahead)} ${clockTime(deadline)}까지 기다립니다.`);
    },
    onReclaim: (owner) => say(owner ? `주인 프로세스가 죽은 잠금을 넘겨받습니다(${owner.branch || owner.worktree}, PID ${owner.pid}).` : "쓰다 만 잠금을 치웁니다."),
  });
  process.on("exit", lock.release);
  for (const signal of SIGNALS) process.off(signal, quit);
  say(`잠금을 잡고 낮은 우선순위로 실행합니다: ${options.command.join(" ")}`);
  process.exitCode = await runChild(options.command, { ...process.env, [HEAVY_TOKEN_VARIABLE]: lock.token });
  lock.release();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((error) => {
    if (error instanceof HeavyLockTimeout) {
      say(`마감 시각이 지나 돌리지 않았습니다. ${describeWait(error.owner, error.ahead)} 다시 부르면 맨 뒤에 섭니다. 처음부터 --wait <분>을 넉넉히 주세요.`);
      process.exitCode = EXIT_LOCK_TIMEOUT;
      return;
    }
    say(error.message);
    process.exitCode = 1;
  });
}
