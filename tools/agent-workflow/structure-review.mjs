/** @module 책임: 화면 부품·훅을 바꾼 pull request에 요구하는 컴포넌트 구조 리뷰(`## 컴포넌트 구조 리뷰` 절)가 어느 파일을 보고 무엇을 묻는지, 어떤 줄이 부품의 짜임을 바꾸는지를 소유한다. 판정 규칙은 structure-gate.mjs가 갖고 `pnpm workflow:pr`과 PR CI가 함께 쓴다. */
import { pathToFileURL } from "node:url";

import { isTestPath } from "./review-record.mjs";
import { OUTSIDE_FILES_LABEL, STRUCTURE_DIFF_ARGS, createStructureGate } from "./structure-gate.mjs";

export { STRUCTURE_DIFF_ARGS };

/** 이 게이트를 들여온 pull request 번호다(#1233). 이 PR이 병합된 시각보다 먼저 연 PR은 새 절을 보지 않는다. */
export const STRUCTURE_GATE_PULL_REQUEST = 1234;

export const STRUCTURE_HEADING = "## 컴포넌트 구조 리뷰";

/**
 * 컴포넌트와 훅이 사는 경로. 디자인 리뷰의 화면 경로와 달리 css·화면 글 사전은 빼고 훅(`use-*.ts`)을 더한다. 확장 패널은 React 없이
 * `.ts`로 그리므로 확장자를 가리지 않는다.
 */
const STRUCTURE_PATHS = [
  /^apps\/web\/src\/.+\.tsx$/u,
  /^apps\/web\/src\/(.+\/)?use-[^/]+\.ts$/u,
  /^apps\/extension\/src\/panel\/.+\.tsx?$/u,
  /^apps\/extension\/src\/entrypoints\/(sidepanel|practice)\/.+\.tsx?$/u,
];

/** 리뷰어가 답하는 구조 질문이다. 뜻과 보는 법은 `eatbid-component-design` 스킬이 소유하고 여기는 이름만 둔다. */
export const STRUCTURE_LABELS = [
  "책임 분리(네 층)",
  "상태의 주인",
  "한곳에 몰린 컴포넌트·훅",
  "그리기만 하는 부품",
  "상태 공유(합성·compound·Provider)",
  OUTSIDE_FILES_LABEL,
  "shadcn 부품",
];

export function isStructurePath(path) {
  if (isTestPath(path)) return false;
  return STRUCTURE_PATHS.some((pattern) => pattern.test(path));
}

/** 주석과, 클래스를 합치는 `cn` import. 둘 다 부품의 짜임과 무관하다. */
const NOT_STRUCTURE_LINE = /^\s*(\/\/|\/\*|\*|\{\/\*)|^import \{ cn \} from /u;

/**
 * 부품의 짜임을 바꾸는 줄의 꼴. 맞은 글자(`match[0]`)로 줄을 구분해, 같은 글자를 지우고 다시 더한 줄은 바뀐 것으로 보지 않는다 — 훅은
 * 이름까지, 상수는 `=` 앞까지만 맞춰 인자나 값만 바꾼 줄을 넘긴다.
 *
 * 줄 하나씩 글자로만 보므로 완전하지 않다. 한 줄짜리 화살표 함수 안의 글자나 prop 기본값을 고치면 구조를 안 바꿨어도 걸린다(칸을 채우면
 * 된다). 놓치는 것은 여러 줄 import에 소문자 이름을 더한 줄, 한 줄 안에 적은 객체 자료형(`| { readonly type: 'a' }`), 한 파일 안에서 다른
 * 부품으로 옮긴 훅이다. 병합된 PR 300개에서는 놓친 파일이 든 PR이 모두 다른 파일에서 걸려 꼴을 넓히지 않았다(#1233).
 */
const STRUCTURE_LINES = [
  { why: "client 경계", pattern: /^["']use (client|server)["']/u },
  { why: "import·export", pattern: /^export\s+const\s+\w+(?=[^=]*=(?!.*=>))|^(import|export)\b.*$/u },
  { why: "import·export", pattern: /^(type\s+)?([A-Z]\w*|use[A-Z]\w*),$|^\}\s*from\s.*$|\bimport\([^)]*\)/u },
  { why: "훅 호출", pattern: /\buse([A-Z]\w*)?(?=\s*(<[^()]*>)?\()/u },
  { why: "context", pattern: /\bcreateContext\b/u },
  { why: "함수·부품 선언", pattern: /^(async\s+)?function\s+\w.*$|^const\s+\w+[^=]*=\s*(async\s*)?(\([^)]*\)[^=]*=>|\w+\s*=>|\(\{$).*$/u },
  { why: "함수·부품 선언", pattern: /^(export\s+)?const\s+\w+[^=]*=\s*(?!use[A-Z])\w+(<.*>)?\((async\s+)?(function\b|\().*$/u },
  { why: "자료형 선언", pattern: /^(type|interface)\s+[A-Z].*$/u },
  { why: "props", pattern: /^(readonly\s+)?(?!(case|default)\b)\w+\??\s*:\s*[^;]+;$/u },
];

export const componentStructureGate = createStructureGate({
  heading: STRUCTURE_HEADING,
  subject: "화면 부품·훅",
  isReviewedPath: isStructurePath,
  diffPaths: ["--", "apps/web/src", "apps/extension/src"],
  labels: STRUCTURE_LABELS,
  /** 이름은 `.agents/skills`·`apps/web/.agents/skills`의 폴더 이름 그대로다. */
  skills: ["eatbid-component-design", "ext-toss-frontend-fundamentals", "vercel-composition-patterns"],
  ignoredLine: NOT_STRUCTURE_LINE,
  structureLines: STRUCTURE_LINES,
  guide: '.agents/skills/eatbid-component-design/SKILL.md "구조 리뷰"',
  outsideFilesHint: "`pnpm report:web-complexity -- --folders`가 일 폴더마다 세어 줍니다.",
  briefCase: "글자나 클래스만 바꿨으면",
  gatePullRequest: STRUCTURE_GATE_PULL_REQUEST,
});

export const structuralSignals = componentStructureGate.signals;
export const judgeStructureReview = componentStructureGate.judge;
export const describeStructureVerdict = componentStructureGate.describe;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) componentStructureGate.runInCi();
