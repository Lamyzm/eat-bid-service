/** @module 책임: 화면을 바꾼 pull request의 본문에 디자인 스킬 다섯·독립 리뷰·소리 내 읽기 리뷰·문장 근거 표·꼴과 넓은 폭 스크린샷·확정 시안 대조를 거친 기록(`## 디자인 리뷰` 절)이 있는지 판정해 `pnpm workflow:pr`과 PR CI가 같은 규칙으로 막게 한다. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

import { judgeSourceComparison, loadLedger } from "./design-sources.mjs";

/**
 * 이 게이트를 들여온 pull request 번호다. 적용 시점의 기준이며, 이 PR이 병합된 시각보다 먼저 연 PR은 건너뛴다.
 * 병합 시각은 코드에 박지 않고 GitHub에서 읽는다 — 리뷰 동안 병합 시각을 미리 알 수 없고, 추측한 값을 박으면
 * 그 사이에 연 PR이 갑자기 막히거나 빠진다.
 */
export const GATE_PULL_REQUEST = 437;

/**
 * 소리 내 읽기 줄과 문장 근거 표를 들여온 pull request 번호다(#479). 이 PR이 병합되기 전에 연 화면 PR은 그 둘을 빼고 판정한다 —
 * 이미 리뷰를 받는 중인 PR이 병합 직전에 새 칸 때문에 갑자기 막히지 않게 하려는 것이다. 나머지 칸은 위 게이트 시점을 따른다.
 */
export const SENTENCE_GATE_PULL_REQUEST = 494;

/**
 * 꼴 줄과 넓은 폭 스크린샷 줄을 들여온 pull request 번호다(#973, 사장님 "기획할 때 조사 단계부터 화면 폭과 비율을 늘 다뤄라").
 * 이 PR이 병합되기 전에 연 화면 PR은 그 둘을 빼고 판정한다 — 리뷰 중인 PR이 병합 직전에 새 칸 때문에 갑자기 막히지 않게 한다.
 */
export const WIDTH_GATE_PULL_REQUEST = 973;

/**
 * `기준 시안`·`대조 사진` 줄과 확정 시안 장부를 들여온 pull request 번호다(#1102·PR #1104 — 랜딩 PR #1097이 확정 고해상도를 보지 않고
 * 만들어져 병합된 뒤 사장님 지시). 이 PR이 병합되기 전에 연 화면 PR은 그 둘을 빼고 판정한다.
 */
export const SOURCE_GATE_PULL_REQUEST = 1104;

/** 본문에서 찾는 절 머리. PR 템플릿과 `apps/web/AGENTS.md` "디자인 리뷰"가 같은 글자를 쓴다. */
export const SECTION_HEADING = "## 디자인 리뷰";

/**
 * 화면을 바꾸는 경로. 폴더 꼴은 ADR 0023·0075(Web)와 ADR 0078(확장)이 정한다.
 * - Web `src` 아래의 `.tsx`·`.css`: route segment, `_ui`, `shell`, `entities`, `shared/ui`가 모두 여기로 그린다.
 * - Web `_ui` 폴더는 `.ts`(보기 모델·문구 고르기)도 화면이다.
 * - 확장의 사이드 패널(`src/panel`)과 그 진입 화면(`entrypoints/sidepanel`·`practice`).
 * - `packages/state-words`: Web과 확장이 함께 쓰는 화면 글 사전이라 낱말 하나가 바뀌어도 두 화면이 바뀐다.
 */
const SCREEN_PATHS = [
  /^apps\/web\/src\/.+\.(tsx|css)$/u,
  /^apps\/web\/src\/(.+\/)?_ui\//u,
  /^apps\/extension\/src\/panel\//u,
  /^apps\/extension\/src\/entrypoints\/(sidepanel|practice)\//u,
  /^packages\/state-words\/src\//u,
];

/** 시험과 시험 표본은 화면을 바꾸지 않는다. 테스트만 고친 PR이 디자인 리뷰를 요구받지 않게 뺀다. */
const NOT_SCREEN_PATHS = [/\.(test|spec)\.[cm]?[jt]sx?$/u, /\/__fixtures__\//u, /\.fixture\.[jt]sx?$/u];

/** 스킬 다섯. 이름은 `.agents/skills`·`apps/web/.agents/skills`의 폴더 이름 그대로다. */
export const DESIGN_SKILLS = [
  "ext-interfaces",
  "ext-ui-ux-pro-max",
  "web-design-guidelines",
  "eatbid-web-accessibility",
  "ext-korean-humanizer",
];

const RESEARCH_LABEL = "참고 조사";
const REVIEWER_LABEL = "리뷰어";
const ROUNDS_LABEL = "독립 리뷰 회차";
const SCREENSHOT_LABEL = "스크린샷(PC 1366×768)";
/** 화면이 넓은 창에서 어떻게 서는지 보이는 증거다. 흐름 꼴은 2560, 판 꼴은 3840 이상까지 적는다(screen-system §4). */
export const WIDE_SCREENSHOT_LABEL = "스크린샷(넓은 폭)";
/** 이 화면이 흐름 꼴인지 판 꼴인지와 그 까닭이다(screen-system §4 꼴 문법). */
export const FORM_LABEL = "꼴";
const FORM_VERDICT = /^(흐름|판|해당 없음)(.*)$/u;
const MOCKUP_LABEL = "시안";
const FINDINGS_HEADING = "### 지적과 처리";

/**
 * 고정 리뷰어 줄이다. 50대 사장님이 소리 내 읽는다고 보고 어색한 문장만 짚는다(ui-words "문장을 실제 쓰임에 댄다" 5). 낱말 금지
 * 목록을 쓰지 않고 문장 근거 표를 보고 판정하므로 스킬 다섯과 따로 둔다.
 */
export const READ_ALOUD_LABEL = "소리 내 읽기";
/** 새 문장마다 국내 서비스의 실제 문장을 붙이는 표의 머리다(ui-words "문장 근거 표"). */
export const SENTENCE_EVIDENCE_HEADING = "### 문장 근거";

/** 스킬 줄의 결과는 이 셋 가운데 하나로 시작한다. "해당 없음"은 까닭이 붙어야 한다. */
const SKILL_VERDICT = /^(통과|고침|해당 없음)(.*)$/u;

export function isScreenPath(path) {
  if (NOT_SCREEN_PATHS.some((pattern) => pattern.test(path))) return false;
  return SCREEN_PATHS.some((pattern) => pattern.test(path));
}

/** 템플릿의 빈칸(`<…>`)이나 줄표·말줄임만 남은 값은 비어 있는 것으로 본다. */
function meaningful(value) {
  const trimmed = String(value ?? "").replace(/<[^>]*>/gu, "").replace(/[\s\-—–…·.]+/gu, "");
  return trimmed.length > 0;
}

/** `## 디자인 리뷰`부터 다음 `## ` 머리 앞까지를 자른다. `###` 아래 절은 그 안에 남는다. */
export function extractSection(body) {
  const lines = String(body ?? "").replace(/\r\n?/gu, "\n").split("\n");
  const start = lines.findIndex((line) => line.trim() === SECTION_HEADING);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##\s/u.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

/** `- 라벨: 값` 줄을 라벨→값으로 모은다. 스킬 이름을 감싼 백틱은 벗긴다. */
function readFields(section) {
  const fields = new Map();
  for (const line of section.split("\n")) {
    const match = line.match(/^\s*[-*]\s*([^:：]+?)\s*[:：]\s*(.*)$/u);
    if (!match) continue;
    const label = match[1].replaceAll("`", "").trim();
    if (!fields.has(label)) fields.set(label, match[2].trim());
  }
  return fields;
}

/** `###` 머리 아래부터 다음 머리 앞까지의 줄을 자른다. 머리가 없으면 null이다. */
function subsection(section, heading) {
  const lines = section.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^#{1,3}\s/u.test(line));
  return end === -1 ? rest : rest.slice(0, end);
}

/** 표의 자료 줄을 칸 배열로 돌려준다. 첫 줄은 머리, 둘째 줄은 `|---|` 구분선이라 뺀다. */
function tableRows(block) {
  return block
    .filter((line) => /^\s*\|/u.test(line))
    .slice(2)
    .map((row) => row.split("|").slice(1, -1));
}

/** `### 지적과 처리` 아래에 표의 자료 줄이 하나라도 있거나 "지적 없음"이라고 적었는지 본다. */
function hasFindingsRecord(section) {
  const block = subsection(section, FINDINGS_HEADING);
  if (block === null) return false;
  if (block.some((line) => /^\s*지적 없음/u.test(line))) return true;
  return tableRows(block).some((cells) => cells.some((cell) => meaningful(cell)));
}

const NO_NEW_SENTENCE = /^\s*[-*]?\s*새 문장 없음/u;

/**
 * `### 문장 근거` 아래에 네 칸(우리 문장·자리·실제 문장·출처)이 모두 찬 줄이 하나 이상 있거나, 까닭을 붙인 `새 문장 없음`이 있는지
 * 본다. 근거 문장이 정말 그 서비스에 있는지는 게이트가 알 수 없어 리뷰어가 본다 — 여기서는 칸을 비운 채 넘기지 못하게만 한다.
 */
function hasSentenceEvidence(section) {
  const block = subsection(section, SENTENCE_EVIDENCE_HEADING);
  if (block === null) return false;
  const none = block.find((line) => NO_NEW_SENTENCE.test(line));
  if (none !== undefined && meaningful(none.replace(NO_NEW_SENTENCE, ""))) return true;
  return tableRows(block).some((cells) => cells.length >= 4 && cells.slice(0, 4).every((cell) => meaningful(cell)));
}

/**
 * 바뀐 경로와 본문으로 판정한다. 순수 함수다. 리뷰가 잘 됐는지는 보지 않는다 — AI 리뷰 finding은 advisory이고
 * (AGENTS 22) 이 게이트는 "리뷰를 했고 그 기록이 정해진 자리에 있다"는 구조만 본다.
 *
 * 문구만 바꾼 작은 변경도 똑같이 적용한다. "작다"를 줄 수로 가르면 경계 바로 아래로 나누어 피할 수 있고, 화면 글은
 * 바로 `ext-korean-humanizer`가 봐야 하는 자리다. 닿지 않는 스킬은 "해당 없음 — 까닭"으로 한 줄이면 된다.
 */
export function judgeDesignReview({
  changedPaths = [],
  body = "",
  sentenceEvidence = true,
  widthEvidence = true,
  sourceEvidence = true,
  ledger = null,
}) {
  const screenPaths = changedPaths.filter(isScreenPath);
  if (screenPaths.length === 0) return { applies: false, ok: true, screenPaths, problems: [] };

  const section = extractSection(body);
  if (section === null) {
    return {
      applies: true,
      ok: false,
      screenPaths,
      problems: [`본문에 \`${SECTION_HEADING}\` 절이 없습니다.`],
    };
  }

  const problems = [];
  const fields = readFields(section);

  // 참고 조사는 화면이 푸는 문제를 시중 서비스가 어떻게 풀었는지 모은 것이다. 게이트는 링크가 있는지만 본다 —
  // 겉모양만 닮은 사례인지는 리뷰어가 가린다. 기존 화면의 문구·버그만 고친 변경은 스킬 줄과 같이 까닭을 붙인
  // `해당 없음`으로 적는다(줄 수로 작은 변경을 면제하지 않는 것과 같은 이유).
  const research = String(fields.get(RESEARCH_LABEL) ?? "");
  const researchHasLink = /https?:\/\/\S+/u.test(research);
  const researchNotApplicable = /^해당 없음/u.test(research) && meaningful(research.replace(/^해당 없음/u, ""));
  if (!researchHasLink && !researchNotApplicable) {
    problems.push(
      `\`${RESEARCH_LABEL}\` 줄에 조사 Artifact나 사례 링크를 하나 이상 적으세요. 기존 화면의 문구·버그만 고쳤으면 \`해당 없음 — 까닭\`을 적으세요.`,
    );
  }

  if (!meaningful(fields.get(REVIEWER_LABEL))) {
    problems.push(`\`${REVIEWER_LABEL}\` 줄이 비었습니다. 화면을 만든 쪽이 아닌 새 세션·서브에이전트를 적으세요.`);
  }

  const rounds = Number.parseInt(String(fields.get(ROUNDS_LABEL) ?? "").match(/\d+/u)?.[0] ?? "", 10);
  if (!(rounds >= 1)) problems.push(`\`${ROUNDS_LABEL}\` 줄에 1 이상의 회차를 적으세요.`);

  for (const skill of DESIGN_SKILLS) {
    const value = fields.get(skill);
    const verdict = String(value ?? "").match(SKILL_VERDICT);
    if (!verdict) {
      problems.push(`\`${skill}\` 줄이 없거나 결과가 \`통과\`·\`고침\`·\`해당 없음\`으로 시작하지 않습니다.`);
    } else if (verdict[1] === "해당 없음" && !meaningful(verdict[2])) {
      problems.push(`\`${skill}\` 줄의 \`해당 없음\`에 까닭을 붙이세요.`);
    }
  }

  if (!meaningful(fields.get(SCREENSHOT_LABEL))) {
    problems.push(`\`${SCREENSHOT_LABEL}\` 줄에 실기동 스크린샷 경로나 링크를 적으세요.`);
  }

  const mockup = String(fields.get(MOCKUP_LABEL) ?? "");
  const mockupIsLink = /https?:\/\/\S+/u.test(mockup);
  const mockupIsNone = /^없음/u.test(mockup) && meaningful(mockup.replace(/^없음/u, ""));
  if (!mockupIsLink && !mockupIsNone) {
    problems.push(`\`${MOCKUP_LABEL}\` 줄에 Artifact 링크를 적거나, 시안이 없으면 \`없음 — 까닭\`을 적으세요.`);
  }

  if (sentenceEvidence) {
    const readAloud = String(fields.get(READ_ALOUD_LABEL) ?? "").match(SKILL_VERDICT);
    if (!readAloud) {
      problems.push(
        `\`${READ_ALOUD_LABEL}\` 줄이 없거나 결과가 \`통과\`·\`고침\`·\`해당 없음\`으로 시작하지 않습니다. 50대 사장님이 소리 내 읽어 어색한 문장만 보는 리뷰어의 판정을 적으세요.`,
      );
    } else if (readAloud[1] === "해당 없음" && !meaningful(readAloud[2])) {
      problems.push(`\`${READ_ALOUD_LABEL}\` 줄의 \`해당 없음\`에 까닭을 붙이세요.`);
    }
    if (!hasSentenceEvidence(section)) {
      problems.push(
        `\`${SENTENCE_EVIDENCE_HEADING}\` 표에 우리 문장·자리·국내 서비스의 실제 문장·출처를 모두 채운 줄을 적거나, 새 문장이 없으면 \`새 문장 없음 — 까닭\`을 적으세요.`,
      );
    }
  }

  if (widthEvidence) {
    const form = String(fields.get(FORM_LABEL) ?? "").match(FORM_VERDICT);
    if (!form || !meaningful(form[2])) {
      problems.push(
        `\`${FORM_LABEL}\` 줄에 이 화면이 \`흐름\`인지 \`판\`인지와 까닭을 적으세요(screen-system §4). 화면 배치를 바꾸지 않았으면 \`해당 없음 — 까닭\`을 적으세요.`,
      );
    }
    const wide = String(fields.get(WIDE_SCREENSHOT_LABEL) ?? "");
    const wideNotApplicable = /^해당 없음/u.test(wide) && meaningful(wide.replace(/^해당 없음/u, ""));
    if (!meaningful(wide) || (/^해당 없음/u.test(wide) && !wideNotApplicable)) {
      problems.push(
        `\`${WIDE_SCREENSHOT_LABEL}\` 줄에 2560(판 꼴이면 3840 이상까지) 스크린샷 경로나 링크를 적으세요. 화면 배치를 바꾸지 않았으면 \`해당 없음 — 까닭\`을 적으세요.`,
      );
    }
  }

  // 확정 시안 장부와의 대조(#1102). `ledger`는 장부를 읽은 링크 → 상태이고, null이면 링크가 장부에 있는지는 보지 않는다.
  if (sourceEvidence) problems.push(...judgeSourceComparison({ fields, ledger }));

  if (!hasFindingsRecord(section)) {
    problems.push(`\`${FINDINGS_HEADING}\` 표에 회차·지적·처리를 한 줄 이상 적거나 \`지적 없음\`을 적으세요.`);
  }

  return { applies: true, ok: problems.length === 0, screenPaths, problems };
}

/**
 * 적용 시점. 이 게이트가 병합되기 전에 연 PR은 이미 다른 규칙 아래에서 리뷰를 받고 있으므로 건너뛴다.
 * 게이트를 들여온 PR 자신과, 그 위에 쌓아 아직 병합 시각이 없는 PR은 적용한다.
 */
export function appliesByOpenedTime({ pullRequestNumber, createdAt, gateMergedAt, gatePullRequest = GATE_PULL_REQUEST }) {
  if (pullRequestNumber === gatePullRequest) return true;
  if (!gateMergedAt) return true;
  return Date.parse(createdAt) >= Date.parse(gateMergedAt);
}

/** 판정 결과를 사람이 읽는 글로 쓴다. `workflow:pr`과 CI 로그가 같은 꼴을 쓴다. */
export function describeVerdict(verdict) {
  if (!verdict.applies) return "화면 파일이 바뀌지 않아 디자인 리뷰 절을 보지 않습니다.";
  const head = `화면 파일 ${verdict.screenPaths.length}개가 바뀌었습니다(예: ${verdict.screenPaths.slice(0, 3).join(", ")}).`;
  if (verdict.ok) return `${head}\n디자인 리뷰 절이 갖춰졌습니다.`;
  return [
    head,
    "디자인 리뷰 기록이 모자랍니다. 절차는 apps/web/AGENTS.md \"디자인 리뷰\", 꼴은 .github/PULL_REQUEST_TEMPLATE.md를 따르세요.",
    ...verdict.problems.map((problem) => `- ${problem}`),
  ].join("\n");
}

function gh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8", shell: false, windowsHide: true });
  if (result.status !== 0) throw new Error(`gh ${args.join(" ")} 실패: ${(result.stderr || "").trim()}`);
  return result.stdout.trim();
}

/**
 * CI 진입점: `git diff --name-only`의 출력을 stdin으로 받는다. 본문은 이벤트 payload가 아니라 GitHub에서 지금 읽는다 —
 * 본문을 고친 뒤 실패한 job만 다시 돌리면(`gh run rerun <id> --failed`) 고친 본문으로 판정받게 하려는 것이다.
 */
function main() {
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") {
    process.stdout.write("pull request 회차가 아니라 디자인 리뷰 절을 보지 않습니다.\n");
    return;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const number = event.pull_request.number;
  const changedPaths = readFileSync(0, "utf8").split(/\r?\n/u).filter(Boolean);

  const gateMergedAt = gh(["api", `repos/${repository}/pulls/${GATE_PULL_REQUEST}`, "--jq", ".merged_at // empty"]);
  if (!appliesByOpenedTime({ pullRequestNumber: number, createdAt: event.pull_request.created_at, gateMergedAt })) {
    process.stdout.write(`#${number}은 디자인 리뷰 게이트(#${GATE_PULL_REQUEST}) 병합 전에 열린 PR이라 건너뜁니다.\n`);
    return;
  }

  // 문장 근거 칸은 그 칸을 들여온 PR(#479)의 병합 시각을 따로 본다. 그 전에 연 화면 PR은 옛 칸만으로 판정한다.
  const sentenceGateMergedAt = gh([
    "api",
    `repos/${repository}/pulls/${SENTENCE_GATE_PULL_REQUEST}`,
    "--jq",
    ".merged_at // empty",
  ]);
  const sentenceEvidence = appliesByOpenedTime({
    pullRequestNumber: number,
    createdAt: event.pull_request.created_at,
    gateMergedAt: sentenceGateMergedAt,
    gatePullRequest: SENTENCE_GATE_PULL_REQUEST,
  });

  // 꼴·넓은 폭 칸은 그 칸을 들여온 PR(#973)의 병합 시각을 따로 본다.
  const widthGateMergedAt = gh([
    "api",
    `repos/${repository}/pulls/${WIDTH_GATE_PULL_REQUEST}`,
    "--jq",
    ".merged_at // empty",
  ]);
  const widthEvidence = appliesByOpenedTime({
    pullRequestNumber: number,
    createdAt: event.pull_request.created_at,
    gateMergedAt: widthGateMergedAt,
    gatePullRequest: WIDTH_GATE_PULL_REQUEST,
  });

  // 기준 시안 칸은 그 칸을 들여온 PR(#1102)의 병합 시각을 따로 본다. 장부는 checkout한 병합 커밋의 파일을 읽는다 —
  // PR이 장부 줄을 함께 고쳤으면 고친 장부로 판정받는다(기획 PR이 장부를 쓰고 같은 PR에서 화면을 고치는 경우).
  const sourceGateMergedAt = gh([
    "api",
    `repos/${repository}/pulls/${SOURCE_GATE_PULL_REQUEST}`,
    "--jq",
    ".merged_at // empty",
  ]);
  const sourceEvidence = appliesByOpenedTime({
    pullRequestNumber: number,
    createdAt: event.pull_request.created_at,
    gateMergedAt: sourceGateMergedAt,
    gatePullRequest: SOURCE_GATE_PULL_REQUEST,
  });
  const ledger = loadLedger(process.cwd());

  const body = gh(["api", `repos/${repository}/pulls/${number}`, "--jq", ".body // empty"]);
  const verdict = judgeDesignReview({ changedPaths, body, sentenceEvidence, widthEvidence, sourceEvidence, ledger });
  process.stdout.write(`${describeVerdict(verdict)}\n`);
  if (!verdict.ok) {
    process.stdout.write(
      `본문을 고친 뒤 실패한 job만 다시 돌리세요: gh run rerun ${process.env.GITHUB_RUN_ID ?? "<run id>"} --failed\n`,
    );
    process.exitCode = 1;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) main();
