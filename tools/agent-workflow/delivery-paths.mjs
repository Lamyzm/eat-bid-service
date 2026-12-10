/** @module 책임: PR이 바꾼 경로에서 릴리스 때만 돌던 무거운 검사(Argo 엄격 lint, 이미지 취약점 스캔)를 PR CI에서도 돌릴지 판정한다. */
import { appendFileSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/**
 * Argo chart render와 product WorkflowTemplate 엄격 lint가 읽는 경로다. render 입력은 `infra/` 아래에만 있고,
 * 검증 스크립트 자체(`infra/verify_argo_platform.py`)도 그 안에 있다. 이 검사를 정의하는 validate.yml이 바뀌어도
 * 돌린다 — 검사를 고친 PR이 그 검사를 한 번도 거치지 않고 병합되면 안 된다.
 */
const ARGO_PATHS = [/^infra\//u, /^\.github\/workflows\/validate\.yml$/u];

/**
 * 이미지 취약점은 기반 이미지·OS 패키지·의존성 잠금에서 온다. 우리 소스만 바뀐 PR은 같은 의존성 위의 같은
 * 기반이라 스캔 결과가 main과 같으므로 건너뛴다. 그 대신 새로 공개된 CVE는 PR이 아니라 릴리스 빌드가 잡는다.
 */
const IMAGE_PATHS = [
  /(^|\/)Dockerfile[^/]*$/u,
  /(^|\/)\.dockerignore$/u,
  /^pnpm-lock\.yaml$/u,
  /^pnpm-workspace\.yaml$/u,
  /(^|\/)package\.json$/u,
  /^apps\/dataplane\/(pyproject\.toml|uv\.lock)$/u,
  /^\.trivyignore\.yaml$/u,
  /^\.github\/workflows\/validate\.yml$/u,
];

/**
 * 바뀐 경로 목록으로 두 검사의 실행 여부를 낸다. PR이 아닌 회차(main push·수동 실행)는 경로를 믿지 않고 Argo
 * lint는 돌린다. 이미지 스캔은 main에서는 곧 이어질 릴리스 빌드가 같은 스캔을 막는 단계로 하므로 건너뛴다.
 *
 * merge queue 회차(`merge_group`, ADR 0112)는 PR 회차처럼 경로로 판정한다. 넘겨받는 경로는 큐 base부터 이 큐 커밋까지
 * 바뀐 것이다. strict가 BEHIND PR을 최신 main 위에서 다시 스캔하던 것을 큐 회차가 이어받는다 — 건너뛰면 병합 결과의
 * 스캔이 릴리스 빌드로 밀린다.
 */
export function judgeDeliveryPaths({ event, changedPaths }) {
  if (event !== "pull_request" && event !== "merge_group") return { argo: true, image: false };
  const touches = (patterns) => changedPaths.some((path) => patterns.some((pattern) => pattern.test(path)));
  return { argo: touches(ARGO_PATHS), image: touches(IMAGE_PATHS) };
}

/** CLI: `git diff --name-only`의 출력을 stdin으로 받아 GITHUB_OUTPUT에 `argo=`·`image=`를 쓴다. */
function main() {
  const changedPaths = readFileSync(0, "utf8").split(/\r?\n/u).filter(Boolean);
  const verdict = judgeDeliveryPaths({ event: process.env.GITHUB_EVENT_NAME, changedPaths });
  const lines = `argo=${verdict.argo}\nimage=${verdict.image}\n`;
  process.stdout.write(lines);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, lines);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
