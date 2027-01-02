/** @module 책임: 운영 server 파드의 명령으로 체험 계정의 읽기 전용 세션을 만들고 그 쿠키를 부른 쪽의 메모리로만 넘긴다(ADR 0159 결정 6). */
import { execFile } from "node:child_process";

const ISSUE_SESSION = ["--context", "eatbid-prod", "-n", "eatbid", "exec", "deploy/server", "--", "/nodejs/bin/node", "dist/platform/auth/trial-session.js"];
const DEADLINE_MILLISECONDS = 60_000;

/** 이 글은 화면에 찍힌다. 표준 출력에는 쿠키가 있을 수 있어 표준 오류만 읽는다. */
const reasonIn = (stderr) => stderr.split(/\r?\n/u).findLast((line) => line.trim() !== "")?.slice(0, 300) ?? "이유 없음";

/** `Set-Cookie` 줄들이다. 부를 때마다 세션을 새로 만들고 앞의 세션은 끝난다. */
export function requestTrialCookies() {
  return new Promise((resolve, reject) => {
    execFile("kubectl", ISSUE_SESSION, { windowsHide: true, timeout: DEADLINE_MILLISECONDS }, (error, stdout, stderr) => {
      if (error === null) resolve(stdout.split(/\r?\n/u).filter((line) => line !== ""));
      else reject(new Error(`체험 세션을 받지 못했습니다: ${error.code === "ENOENT" ? "kubectl이 없습니다" : reasonIn(stderr)}`));
    });
  });
}
