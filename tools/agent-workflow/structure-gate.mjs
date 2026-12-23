/** @module 책임: 구조 리뷰 게이트 둘(화면 부품, 서버·dataplane)이 pull request 본문의 리뷰 절을 같은 규칙으로 판정하게 한다 — 칸을 갖췄는지, 한 줄로 줄인 기록이 diff와 맞는지, 어느 PR부터 보는지. 무엇을 묻는지는 게이트마다 넘겨받는다. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

import {
  appliesByOpenedTime,
  extractSection,
  gh,
  meaningful,
  readFields,
  reviewerProblems,
  unhandledFindings,
  verdictProblem,
} from "./review-record.mjs";

export const OUTSIDE_FILES_LABEL = "폴더를 지울 때 고칠 바깥 파일";

const READ_LABEL = "읽은 것";
const BRIEF_LABEL = "구조 변경";
const BRIEF_NONE = /^없음/u;

/**
 * `git diff`에 넘기는 인자. 줄마다 어느 파일의 더한 줄인지만 알면 되므로 문맥 줄 없이 받고, 옮긴 파일도 새 파일로 센다. 경로 머리 `a/`·`b/`를
 * 못 박는 것은 개인 git 설정(`diff.noprefix`)이 머리를 없애면 바뀐 파일을 하나도 못 찾아 한 줄 기록이 늘 통과하기 때문이다.
 */
export const STRUCTURE_DIFF_ARGS = [
  ...["-c", "core.quotepath=off", "diff", "-U0", "--no-renames", "--no-color", "--no-ext-diff"],
  ...["--src-prefix=a/", "--dst-prefix=b/"],
];

/** diff 조각에서 `sign`(`+`·`-`)으로 시작하는 줄 가운데 짜임에 관한 것만 까닭과 그 줄을 구분하는 글자로 옮긴다. */
function structureLines(spec, hunks, sign) {
  return hunks
    .split("\n")
    .filter((line) => line.startsWith(sign))
    .map((line) => line.slice(1).trim())
    .filter((line) => !spec.ignoredLine.test(line))
    .flatMap((line) =>
      spec.structureLines.flatMap(({ why, pattern }) => {
        const match = line.match(pattern);
        return match ? [{ why, key: match[0] }] : [];
      }),
    );
}

/**
 * diff에서 구조가 바뀐 파일을 찾는다. 파일마다 처음 걸린 까닭 하나면 충분하다 — 한 줄 기록을 받을지 정하는 데만 쓰고, 무엇이 잘못됐는지는
 * 리뷰어가 본다. 지우기만 한 변경은 새 결합을 만들지 않으므로 신호로 세지 않는다.
 */
function structuralSignals(spec, diff) {
  const signals = [];
  for (const file of String(diff ?? "").split(/^(?=diff --git )/mu)) {
    const path = file.match(/^\+\+\+ b\/(.+?)\t?$/mu)?.[1];
    if (!path || !spec.isReviewedPath(path)) continue;
    const firstHunk = file.search(/^@@ /mu);
    if (/^new file mode/mu.test(file.slice(0, firstHunk))) {
      signals.push({ path, why: "새 파일" });
      continue;
    }
    const hunks = file.slice(firstHunk);
    const removed = structureLines(spec, hunks, "-").map(({ key }) => key);
    const hit = structureLines(spec, hunks, "+").find(({ key }) => {
      const same = removed.indexOf(key);
      if (same !== -1) removed.splice(same, 1);
      return same === -1;
    });
    if (hit) signals.push({ path, why: hit.why });
  }
  return signals;
}

/**
 * GitHub이 화면에 그리지 않는 주석을 걷는다. 템플릿 설명 안의 스킬 이름과 칸 이름을 답으로 읽지 않게 한다. 코드로 적은 `<!--`는 화면에
 * 보이는 글이라 주석의 시작으로 읽지 않는다 — 읽으면 그 뒤의 절이 통째로 사라진다.
 */
function withoutComments(body) {
  return String(body ?? "")
    .replace(/<!--[\s\S]*?-->|```[\s\S]*?```|`[^`\n]*`/gu, (found) => (found.startsWith("<!--") ? "" : found.replaceAll("<!--", "")))
    .replace(/^ {0,3}<!--[\s\S]*/mu, "");
}

/** `- 라벨:` 줄부터 다음 최상위 목록·머리 앞까지의 글. 목록을 안으로 접어 적은 값도 읽는다. */
function readBlock(section, label) {
  const lines = section.split("\n");
  const start = lines.findIndex((line) => line.replaceAll("`", "").match(/^[-*]\s*([^:：]+?)\s*[:：]/u)?.[1] === label);
  if (start === -1) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^([-*]\s|#{1,6}\s)/u.test(line));
  return [lines[start], ...(end === -1 ? rest : rest.slice(0, end))].join("\n");
}

/** `구조 변경: 없음 — 까닭` 한 줄이 diff와 맞는지 본다. */
function briefProblems(spec, { brief, diff }) {
  if (!BRIEF_NONE.test(brief) || !meaningful(brief.replace(BRIEF_NONE, ""))) {
    return [`\`${BRIEF_LABEL}\` 줄은 \`없음 — 까닭\`으로 적으세요. 구조가 바뀌었으면 이 줄을 지우고 아래 칸을 채웁니다.`];
  }
  if (diff === null) return [`diff를 읽지 못해 \`${BRIEF_LABEL}: 없음\`이 맞는지 볼 수 없습니다. 칸을 모두 채우세요.`];
  return structuralSignals(spec, diff).map(
    ({ path, why }) => `\`${BRIEF_LABEL}: 없음\`이라고 적었지만 ${path}에 구조가 바뀐 줄이 있습니다(${why}). 칸을 모두 채우세요.`,
  );
}

/** 칸을 모두 `해당 없음`으로 적은 기록은 `구조 변경: 없음`과 같은 말이라 같은 diff로 대조한다. 안 그러면 한 줄이 막혔을 때의 샛길이 된다. */
function allSkippedProblems(spec, { fields, diff }) {
  if (!spec.labels.every((label) => /^해당 없음/u.test(fields.get(label) ?? ""))) return [];
  if (diff === null) return ["diff를 읽지 못해 칸이 모두 `해당 없음`인 기록이 맞는지 볼 수 없습니다."];
  return structuralSignals(spec, diff).map(
    ({ path, why }) =>
      `칸이 모두 \`해당 없음\`이지만 ${path}에 구조가 바뀐 줄이 있습니다(${why}). 그 변경을 본 칸에는 \`통과\`나 \`고침\`을 적으세요.`,
  );
}

function fullProblems(spec, { section, fields, diff }) {
  const problems = [...reviewerProblems({ fields, section, roundsLabel: "회차" }), ...unhandledFindings(section)];
  for (const label of spec.labels) {
    const problem = verdictProblem(label, fields.get(label));
    if (problem) problems.push(problem);
  }
  problems.push(...allSkippedProblems(spec, { fields, diff }));

  const outside = String(fields.get(OUTSIDE_FILES_LABEL) ?? "");
  if (/^(통과|고침)/u.test(outside) && !/\d+\s*곳/u.test(outside)) {
    problems.push(`\`${OUTSIDE_FILES_LABEL}\` 줄에 몇 곳인지 \`N곳\`으로 적으세요. ${spec.outsideFilesHint}`);
  }

  const read = readBlock(section, READ_LABEL);
  const unread = spec.skills.filter((skill) => !read.includes(skill));
  if (unread.length > 0) {
    problems.push(`\`${READ_LABEL}\` 줄에 리뷰어가 읽은 스킬이 빠졌습니다: ${unread.map((skill) => `\`${skill}\``).join(", ")}`);
  }
  return problems;
}

function judge(spec, { changedPaths = [], body = "", diff = null }) {
  const structurePaths = changedPaths.filter(spec.isReviewedPath);
  if (structurePaths.length === 0) return { applies: false, ok: true, structurePaths, problems: [] };

  const section = extractSection(withoutComments(body), spec.heading);
  if (section === null) {
    return { applies: true, ok: false, structurePaths, problems: [`본문에 \`${spec.heading}\` 절이 없습니다.`] };
  }

  const fields = readFields(section);
  const brief = fields.get(BRIEF_LABEL);
  const onlyBrief = brief !== undefined && !spec.labels.some((label) => meaningful(fields.get(label)));
  const problems = onlyBrief ? briefProblems(spec, { brief, diff }) : fullProblems(spec, { section, fields, diff });
  return { applies: true, ok: problems.length === 0, structurePaths, problems };
}

function describe(spec, verdict) {
  const name = spec.heading.replace("## ", "");
  if (!verdict.applies) return `${spec.subject}이 바뀌지 않아 ${name} 절을 보지 않습니다.`;
  const head = `${spec.subject} ${verdict.structurePaths.length}개가 바뀌었습니다(예: ${verdict.structurePaths.slice(0, 3).join(", ")}).`;
  if (verdict.ok) return `${head}\n${name} 절이 갖춰졌습니다.`;
  return [
    head,
    `${name} 기록이 모자랍니다. 보는 법은 ${spec.guide}, 꼴은 .github/PULL_REQUEST_TEMPLATE.md를 따르세요.`,
    `${spec.briefCase} \`- ${BRIEF_LABEL}: 없음 — 까닭\` 한 줄이면 됩니다.`,
    ...verdict.problems.map((problem) => `- ${problem}`),
  ].join("\n");
}

/** PR 병합 커밋과 그 첫 부모 사이를 git으로 읽는다. checkout이 부모까지 받아 와야 한다(fetch-depth 2). */
function git(args) {
  const result = spawnSync("git", args, { encoding: "utf8", shell: false, windowsHide: true, maxBuffer: 256 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} 실패: ${(result.stderr || result.error?.message || "").trim()}`);
  return result.stdout;
}

/** CI 진입점. 본문은 이벤트 payload가 아니라 GitHub에서 지금 읽어, 본문을 고친 뒤 실패한 job만 다시 돌려도 고친 본문으로 판정한다. */
function runInCi(spec) {
  const name = spec.heading.replace("## ", "");
  if (process.env.GITHUB_EVENT_NAME !== "pull_request") {
    process.stdout.write(`pull request 회차가 아니라 ${name} 절을 보지 않습니다.\n`);
    return;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
  const number = event.pull_request.number;

  const range = ["HEAD^1", "HEAD"];
  const changedPaths = git(["-c", "core.quotepath=off", "diff", "--name-only", "--no-renames", ...range]).split(/\r?\n/u).filter(Boolean);
  // 볼 파일을 안 바꾼 PR은 여기서 끝낸다. 게이트 시각을 읽는 GitHub 호출이 실패해도 상관없는 PR까지 막히지 않는다.
  if (!changedPaths.some(spec.isReviewedPath)) {
    process.stdout.write(`${describe(spec, judge(spec, { changedPaths }))}\n`);
    return;
  }

  const gateMergedAt = gh(["api", `repos/${repository}/pulls/${spec.gatePullRequest}`, "--jq", ".merged_at // empty"]);
  const applies = appliesByOpenedTime({
    pullRequestNumber: number,
    createdAt: event.pull_request.created_at,
    gateMergedAt,
    gatePullRequest: spec.gatePullRequest,
  });
  if (!applies) {
    process.stdout.write(`#${number}은 ${name} 게이트(#${spec.gatePullRequest}) 병합 전에 열린 PR이라 건너뜁니다.\n`);
    return;
  }

  const diff = git([...STRUCTURE_DIFF_ARGS, ...range, ...spec.diffPaths]);
  const body = gh(["api", `repos/${repository}/pulls/${number}`, "--jq", ".body // empty"]);
  const verdict = judge(spec, { changedPaths, body, diff });
  process.stdout.write(`${describe(spec, verdict)}\n`);
  if (!verdict.ok) {
    process.stdout.write(`본문을 고친 뒤 실패한 job만 다시 돌리세요: gh run rerun ${process.env.GITHUB_RUN_ID ?? "<run id>"} --failed\n`);
    process.exitCode = 1;
  }
}

/**
 * 리뷰 절 하나의 판정기를 만든다. `spec`이 무엇을 묻는지(보는 경로, 칸, 읽을 스킬, 구조가 바뀐 줄의 꼴)를 갖고, 판정 규칙은 여기 하나다.
 *
 * `judge`는 순수 함수다. 구조가 좋은지는 보지 않는다 — 그 판단은 리뷰어의 몫이고(AGENTS 22) 여기서는 새 리뷰어가 정해진 질문에 답한 기록이
 * 있는지만 본다. 구조를 안 바꾼 PR은 `구조 변경: 없음 — 까닭` 한 줄이면 된다. 작은 변경을 줄 수로 가리면 나누어 피할 수 있어, 대신 그 말이
 * 맞는지 diff로 본다. `diff`가 null이면 확인할 수 없으므로 한 줄을 받지 않는다.
 */
export function createStructureGate(spec) {
  return {
    ...spec,
    signals: (diff) => structuralSignals(spec, diff),
    judge: (input) => judge(spec, input),
    describe: (verdict) => describe(spec, verdict),
    runInCi: () => runInCi(spec),
  };
}
