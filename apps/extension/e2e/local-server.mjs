/** @module 책임: 시험 도구가 쓰는 127.0.0.1 서버(가짜 eaT, 가짜 Server) 하나를 자식 프로세스로 켜고 답할 때까지 기다린다. 도구가 끝나면 함께 끝낸다. */
import { spawn } from "node:child_process";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = fileURLToPath(new URL("..", import.meta.url));
const READY_DEADLINE_MILLISECONDS = 15_000;

/** `file`은 확장 패키지 폴더 기준 경로이고, `origin`의 `/health`가 답하면 켜진 것이다. 끄는 함수를 돌려준다. */
export async function startLocalServer(file, { origin, env }) {
  // 부르는 도구의 표준 출력은 결과일 수 있어 서버의 글을 섞지 않는다.
  const server = spawn(process.execPath, [path.join(PACKAGE_ROOT, file)], { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, ...env } });
  const stop = () => void server.kill();
  process.on("exit", stop);
  const deadline = Date.now() + READY_DEADLINE_MILLISECONDS;
  while (server.exitCode === null && Date.now() < deadline) {
    if (await fetch(`${origin}/health`).then((response) => response.ok, () => false)) return stop;
    await sleep(200);
  }
  stop();
  throw new Error(`켜지지 않았습니다: ${origin}`);
}
