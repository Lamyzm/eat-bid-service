/** @module 책임: 서버·dataplane 운영 코드를 바꾼 pull request에 요구하는 서버 구조 리뷰(`## 서버 구조 리뷰` 절, ADR 0131)가 어느 파일을 보고 무엇을 묻는지, 어떤 줄이 서버 코드의 짜임을 바꾸는지를 소유한다. 판정 규칙은 structure-gate.mjs가 갖고 `pnpm workflow:pr`과 PR CI가 함께 쓴다. */
import { pathToFileURL } from "node:url";

import { isTestPath } from "./review-record.mjs";
import { OUTSIDE_FILES_LABEL, createStructureGate } from "./structure-gate.mjs";

/** 이 게이트를 들여온 pull request 번호다(#1255). 이 PR이 병합된 시각보다 먼저 연 PR은 이 절을 보지 않는다. */
const GATE_PULL_REQUEST = 1265;

const REVIEWED_PATHS = [/^apps\/server\/src\/(?!testing\/).+\.ts$/u, /^apps\/dataplane\/src\/eatbid\/(?!generated\/).+\.py$/u];

function isReviewedPath(path) {
  return !isTestPath(path) && !/\/testing\//u.test(path) && REVIEWED_PATHS.some((pattern) => pattern.test(path));
}

/** TypeScript와 Python의 주석. */
const NOT_STRUCTURE_LINE = /^\s*(\/\/|\/\*|\*|#)/u;

/**
 * 서버 코드의 짜임을 바꾸는 줄의 꼴. SQL, 조건, 상수 값, 함수 본문만 바꾼 PR은 걸리지 않는다. 줄 하나씩 글자로만 보므로 놓치는 꼴이 있다: 여러 줄에
 * 나누어 적은 함수 서명의 가운데 줄, 반환 자료형 없는 method, `readonly` 없는 주입, module의 `providers` 목록, Python의 자료 필드와 장식자. 본문
 * 안의 지역 변수와 글자로 구분되지 않아 넣지 않았고, 이런 변경은 대개 import나 선언이 함께 바뀌어 걸린다.
 */
const STRUCTURE_LINES = [
  { why: "import·export", pattern: /^export\s+const\s+\w+(?=[^=]*=(?!.*=>))|^(import|export)\b.*$|^from\s+\S+\s+import\b.*$/u },
  { why: "import·export", pattern: /^(type\s+)?[A-Z]\w*,$|^\}\s*from\s.*$/u },
  { why: "함수·class 선언", pattern: /^(async\s+)?(def|function)\s+\w.*$|^(abstract\s+)?class\s+\w.*$|^const\s+\w+[^=]*=\s*(async\s*)?\([^)]*\)[^=]*=>.*$/u },
  { why: "함수·class 선언", pattern: /^((private|protected|public|static|async|override)\s+)*(?!(if|for|while|switch|catch|return)\b)\w+(<[^()]*>)?\([^)]*\)\s*:\s*[^{]+\{$/u },
  { why: "자료형·port 선언", pattern: /^(type|interface)\s+[A-Z].*$|^(readonly\s+)?(?!(case|default)\b)\w+\??\s*(\([^)]*\))?\s*:\s*[^;]+;$/u },
  { why: "주입", pattern: /\b(private|protected|public)\s+readonly\s+\w+.*$|^(provide|inject)\s*:.*$/u },
];

export const serverStructureGate = createStructureGate({
  heading: "## 서버 구조 리뷰",
  subject: "서버·dataplane 운영 파일",
  isReviewedPath,
  diffPaths: ["--", "apps/server/src", "apps/dataplane/src"],
  /** 뜻과 보는 법은 `eatbid-vertical-slice` 스킬이 소유하고 여기는 이름만 둔다. */
  labels: [
    OUTSIDE_FILES_LABEL,
    "요청 하나를 따라 읽는 길",
    "이름과 반환의 약속",
    "바뀌는 까닭",
    "함께 쓰는 코드의 자리",
    "port의 값",
  ],
  skills: ["eatbid-vertical-slice", "ext-toss-frontend-fundamentals"],
  ignoredLine: NOT_STRUCTURE_LINE,
  structureLines: STRUCTURE_LINES,
  guide: '.agents/skills/eatbid-vertical-slice/SKILL.md "서버 구조 리뷰"',
  outsideFilesHint: "`node tools/architecture/check-server-boundaries.mjs --folders`가 서버 기능 폴더마다 세어 줍니다.",
  briefCase: "SQL이나 함수 본문만 바꿨으면",
  gatePullRequest: GATE_PULL_REQUEST,
});

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) serverStructureGate.runInCi();
