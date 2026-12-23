/**
 * @module 책임: 이 clone의 여러 worktree에서 지금 함께 도는 커밋 검사가 몇 개인지 센다(#1297). 잠금이 아니라 표시라서 아무도 기다리지 않는다.
 *
 * 실행마다 git common dir에 자기 PID를 이름으로 한 빈 파일을 두고, 끝나면 지운다. 강제로 끊겨 남은 파일은 다음에 세는 쪽이
 * 지운다. 잘못 세도 커밋은 막히지 않고 검사 수가 달라질 뿐이라, 무거운 명령의 잠금처럼 생성 시각까지 대조하지 않는다.
 */
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { processExists } from "../dev/process-table.mjs";

/** 이보다 오래된 표시는 검사가 아니라, 끊긴 검사의 PID를 다른 프로그램이 물려받은 것으로 본다. */
const STALE_AFTER_MS = 30 * 60_000;

export const concurrentRunsFolder = (commonDirectory) => path.join(commonDirectory, "eatbid", "commit-checks");

/**
 * 자신을 표시하고, 자신을 포함한 수를 세는 `count`와 표시를 지우는 `leave`를 돌려준다. 폴더를 쓰지 못하면 혼자 도는 것으로 센다.
 * @returns {{ count: () => number, leave: () => void }}
 */
export function joinConcurrentRuns(folder, { pid = process.pid, exists = processExists, now = Date.now } = {}) {
  const mark = path.join(folder, String(pid));
  try {
    mkdirSync(folder, { recursive: true });
    writeFileSync(mark, "");
  } catch {
    return { count: () => 1, leave: () => {} };
  }
  const isRunning = (name) => {
    if (name === String(pid)) return true;
    const file = path.join(folder, name);
    try {
      if (exists(Number(name)) && now() - statSync(file).mtimeMs < STALE_AFTER_MS) return true;
      rmSync(file, { force: true });
    } catch {
      // 그 사이 주인이 스스로 지웠다.
    }
    return false;
  };
  return {
    count: () => {
      try {
        return Math.max(1, readdirSync(folder).filter((name) => /^\d+$/u.test(name) && isRunning(name)).length);
      } catch {
        return 1;
      }
    },
    leave: () => {
      try {
        rmSync(mark, { force: true });
      } catch {
        // Windows는 다른 프로그램이 열어 둔 파일을 지우지 못하게 한다. 통과한 커밋을 이것 때문에 막지 않는다. 다음에 세는 쪽이 지운다.
      }
    },
  };
}
