/** @module 책임: pull request 본문에 남기는 리뷰 기록(`## …` 절, `- 라벨: 값` 줄, `### 지적과 처리` 표)을 읽는 법과 그 기록을 언제부터 요구하는지를 소유해, 디자인 리뷰와 컴포넌트 구조 리뷰 게이트가 같은 꼴을 같은 규칙으로 읽게 한다. */
import { spawnSync } from "node:child_process";

export const FINDINGS_HEADING = "### 지적과 처리";

/** 결과를 적는 칸은 이 셋 가운데 하나로 시작한다. */
export const VERDICT = /^(통과|고침|해당 없음)(.*)$/su;

/** 시험과 시험 표본은 화면도 부품도 아니다. 시험만 고친 PR이 리뷰 기록을 요구받지 않게 두 게이트가 함께 뺀다. */
const TEST_PATHS = [/\.(test|spec)\.[cm]?[jt]sx?$/u, /\/__fixtures__\//u, /\.fixture\.[jt]sx?$/u];

export function isTestPath(path) {
  return TEST_PATHS.some((pattern) => pattern.test(path));
}

/** 템플릿의 빈칸(`<…>`)이나 줄표·말줄임만 남은 값은 비어 있는 것으로 본다. */
export function meaningful(value) {
  const trimmed = String(value ?? "").replace(/<[^>]*>/gu, "").replace(/[\s\-—–…·.]+/gu, "");
  return trimmed.length > 0;
}

/** `통과`·`고침`이거나 까닭이 붙은 `해당 없음`이면 null, 아니면 무엇이 모자란지 글로 돌려준다. */
export function verdictProblem(label, value) {
  const verdict = String(value ?? "").match(VERDICT);
  if (!verdict) return `\`${label}\` 줄이 없거나 결과가 \`통과\`·\`고침\`·\`해당 없음\`으로 시작하지 않습니다.`;
  if (verdict[1] === "해당 없음" && !meaningful(verdict[2])) return `\`${label}\` 줄의 \`해당 없음\`에 까닭을 붙이세요.`;
  return null;
}

/** `heading`부터 다음 `## ` 머리 앞까지를 자른다. `###` 아래 절은 그 안에 남는다. 절이 없으면 null이다. */
export function extractSection(body, heading) {
  const lines = String(body ?? "").replace(/\r\n?/gu, "\n").split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^##\s/u.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
}

/** `- 라벨: 값` 줄을 라벨→값으로 모은다. 라벨을 감싼 백틱은 벗긴다. */
export function readFields(section) {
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
export function subsection(section, heading) {
  const lines = section.split("\n");
  const start = lines.findIndex((line) => line.trim() === heading);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^#{1,3}\s/u.test(line));
  return end === -1 ? rest : rest.slice(0, end);
}

/** 표의 자료 줄을 칸 배열로 돌려준다. 첫 줄은 머리, 둘째 줄은 `|---|` 구분선이라 뺀다. */
export function tableRows(block) {
  return block
    .filter((line) => /^\s*\|/u.test(line))
    .slice(2)
    .map((row) => row.split("|").slice(1, -1));
}

/** 두 게이트가 함께 요구하는 줄 셋(리뷰어·회차·지적과 처리) 가운데 비어 있는 것을 글로 돌려준다. */
export function reviewerProblems({ fields, section, roundsLabel }) {
  const problems = [];
  if (!meaningful(fields.get("리뷰어"))) {
    problems.push("`리뷰어` 줄이 비었습니다. 이 변경을 구현하지 않은 새 세션·서브에이전트를 적으세요.");
  }
  const rounds = Number.parseInt(String(fields.get(roundsLabel) ?? "").match(/\d+/u)?.[0] ?? "", 10);
  if (!(rounds >= 1)) problems.push(`\`${roundsLabel}\` 줄에 1 이상의 회차를 적으세요.`);
  if (!hasFindingsRecord(section)) {
    problems.push(`\`${FINDINGS_HEADING}\` 표에 회차·지적·처리를 한 줄 이상 적거나 \`지적 없음\`을 적으세요.`);
  }
  return problems;
}

/** `### 지적과 처리` 아래에 표의 자료 줄이 하나라도 있거나 "지적 없음"이라고 적었는지 본다. */
function hasFindingsRecord(section) {
  const block = subsection(section, FINDINGS_HEADING);
  if (block === null) return false;
  if (block.some((line) => /^\s*지적 없음/u.test(line))) return true;
  return tableRows(block).some((cells) => cells.some((cell) => meaningful(cell)));
}

/** 지적이 없던 회차를 표의 한 줄로 적은 꼴. 칸 전체가 이 말일 때만 뺀다 — 뒤에 다른 지적을 이어 적은 줄은 처리가 있어야 한다. */
const NO_FINDING = /^[*`\s]*(막는\s*)?지적\s*없음[*`.\s]*$/u;

/** 칸 안에 적은 `\|`는 GitHub이 글자로 그리므로 칸을 나누지 않는다. */
function tableCells(line) {
  return line.trim().replace(/^\|/u, "").replace(/(?<!\\)\|$/u, "").split(/(?<!\\)\|/u);
}

/**
 * `### 지적과 처리` 표에서 `처리`가 빈 지적을 짚는다. 구조 리뷰만 부른다 — 디자인 리뷰는 표에 기록이 있는지만 보던 규칙을 그대로 둔다.
 * 처리가 옳은지는 보지 않는다. 고쳤거나 고치지 않은 까닭이 적혀 있기만 하면 된다.
 */
export function unhandledFindings(section) {
  const lines = (subsection(section, FINDINGS_HEADING) ?? []).filter((line) => /^\s*\|/u.test(line));
  const [header = [], , ...rows] = lines.map(tableCells);
  const findings = rows.filter((cells) => cells.some((cell) => meaningful(cell)));
  if (findings.length === 0) return [];

  const column = (name) => header.findIndex((cell) => cell.replace(/[`*\s]/gu, "").startsWith(name));
  const handling = column("처리");
  if (handling === -1) return [`\`${FINDINGS_HEADING}\` 표에 \`처리\` 열이 없습니다.`];
  return findings.flatMap((cells, index) => {
    const finding = (cells[column("지적")] ?? "").trim();
    const where = `\`${FINDINGS_HEADING}\` 표의 ${index + 1}번째 지적(${finding.slice(0, 40)})`;
    // 칸이 밀리면 앞 칸의 글을 처리로 읽는다. GitHub도 넘친 칸을 그리지 않아 처리가 화면에서 사라진다.
    if (cells.length > header.length) return [`${where}은 칸이 머리보다 많습니다. 칸 안의 세로줄은 \`\\|\`로 적으세요.`];
    if (meaningful(cells[handling]) || NO_FINDING.test(finding)) return [];
    return [
      `${where}에 \`처리\`가 비었습니다. 고친 내용이나 고치지 않은 까닭을 적으세요. 지적이 없던 회차면 지적 칸에 \`지적 없음\`만 적습니다.`,
    ];
  });
}

/**
 * 적용 시점. 게이트가 병합되기 전에 연 PR은 이미 다른 규칙 아래에서 리뷰를 받고 있으므로 건너뛴다.
 * 게이트를 들여온 PR 자신과, 그 위에 쌓아 아직 병합 시각이 없는 PR은 적용한다.
 */
export function appliesByOpenedTime({ pullRequestNumber, createdAt, gateMergedAt, gatePullRequest }) {
  if (pullRequestNumber === gatePullRequest) return true;
  if (!gateMergedAt) return true;
  return Date.parse(createdAt) >= Date.parse(gateMergedAt);
}

/** GitHub에서 읽는다. 읽지 못하면 던진다 — 본문이나 병합 시각을 모르는 채 통과시키지 않는다. */
export function gh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`gh ${args.join(" ")} 실패: ${(result.error?.message ?? result.stderr ?? "").trim()}`);
  return result.stdout.trim();
}
