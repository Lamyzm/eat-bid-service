import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { judgeMigrationProof } from "./migration-proof.mjs";
import { judgeMigrationSafety } from "./migration-safety.mjs";
import { STRUCTURE_GATES, issueFromBranch, issueProblem, moveCardOrWarn, optionsFromArgs, planPullRequest } from "./pull-request.mjs";

test("issue branch는 push·생성·보드 옮기기·자동 병합을 순서대로 계획한다", () => {
  const plan = planPullRequest({ branch: "chore/216-remove-linear", subject: "chore: Linear를 걷는다 (#216)" });

  assert.equal(plan.ok, true);
  assert.deepEqual(plan.issue, { kind: "github", number: 216 });
  assert.deepEqual(plan.steps.map((step) => step.label), ["push", "create", "board", "auto-merge"]);
  assert.deepEqual(plan.steps[0].args, ["push", "--set-upstream", "origin", "chore/216-remove-linear"]);
  assert.deepEqual(plan.steps[2], { label: "board", issue: 216, status: "리뷰" });
  assert.equal(plan.steps[3].args.includes("--auto"), true);
});

test("본문은 병합 때 issue를 닫는 Closes 줄과 병합 판정자를 말한다", () => {
  const plan = planPullRequest({ branch: "fix/42-floor-rate", subject: "제목" });

  const body = plan.steps[1].args.at(-1);
  assert.match(body, /^Closes #42$/mu);
  assert.match(body, /변경 검증/u);
});

test("Linear 시절 eat-N 가지는 열되 GitHub issue를 닫지 않고 기록으로만 남긴다", () => {
  const plan = planPullRequest({ branch: "eat-369-seat-assignment", subject: "제목" });

  assert.equal(plan.ok, true);
  const body = plan.steps[1].args.at(-1);
  assert.match(body, /Linear 기록: EAT-369/u);
  assert.equal(plan.steps.some((step) => step.label === "board"), false);
  assert.doesNotMatch(body, /Closes/u);
});

test("main에서는 pull request를 열지 않는다", () => {
  const plan = planPullRequest({ branch: "main", subject: "제목" });

  assert.equal(plan.ok, false);
  assert.match(plan.message, /issue branch/u);
});

test("issue 번호가 없는 가지는 원격에 닿기 전에 모양을 알려 주고 멈춘다", () => {
  for (const branch of ["integration", "chore/remove-linear", "216-remove-linear", "chore/216"]) {
    const plan = planPullRequest({ branch, subject: "제목" });
    assert.equal(plan.ok, false, branch);
    assert.match(plan.message, /<type>\/<issue 번호>-<slug>/u);
  }
});

test("가지 이름의 번호가 없는 issue이거나 PR 번호면 원격에 닿기 전에 멈출 이유를 말한다", () => {
  assert.equal(issueProblem(216, { status: 0, stdout: "https://github.com/a/b/issues/216" }), null);
  assert.match(issueProblem(216, { status: 0, stdout: "https://github.com/a/b/pull/216" }), /#216은 issue가 아니라 pull request/u);
  assert.match(issueProblem(999999, { status: 1, stdout: "" }), /issue #999999을 GitHub에서 읽지 못했습니다/u);
});

test("커밋이 없으면 push하지 않는다", () => {
  const plan = planPullRequest({ branch: "chore/216-remove-linear", subject: null });

  assert.equal(plan.ok, false);
  assert.match(plan.message, /커밋/u);
});

test("가지 이름 해석은 GitHub 번호를 먼저 보고 둘 다 없으면 모른다고 답한다", () => {
  assert.deepEqual(issueFromBranch("feat/7-a"), { kind: "github", number: 7 });
  assert.deepEqual(issueFromBranch("EAT-12-legacy"), { kind: "linear", identifier: "EAT-12" });
  assert.equal(issueFromBranch(""), null);
  assert.equal(issueFromBranch(undefined), null);
});

const SCREEN_CHANGE = ["apps/web/src/app/(workspace)/work/_ui/work-row.tsx"];

test("화면 파일을 바꾼 가지는 디자인 리뷰 절 없이 원격에 닿기 전에 멈춘다", () => {
  const plan = planPullRequest({ branch: "feat/50-work-row", subject: "제목", changedPaths: SCREEN_CHANGE });

  assert.equal(plan.ok, false);
  assert.match(plan.message, /디자인 리뷰/u);
  assert.match(plan.message, /--body-file/u);
});

const DESIGN_REVIEW = [
  "## 디자인 리뷰",
  "",
  "- 참고 조사: 해당 없음 — 기존 화면의 간격만 고침",
  "- 리뷰어: 새 서브에이전트",
  "- 독립 리뷰 회차: 1",
  "- `ext-interfaces`: 통과",
  "- `ext-ui-ux-pro-max`: 통과",
  "- `web-design-guidelines`: 통과",
  "- `eatbid-web-accessibility`: 통과",
  "- `ext-korean-humanizer`: 해당 없음 — 글을 바꾸지 않음",
  "- 소리 내 읽기: 해당 없음 — 글을 바꾸지 않음",
  "- 스크린샷(PC 1366×768): shots/work-1366.png",
  "- 스크린샷(넓은 폭): shots/work-2560.png",
  "- 꼴: 흐름 — 기존 목록 화면, 넓으면 줄기",
  "- 기준 시안: https://claude.ai/artifact/52qpG9JhDWY8z9SHPMjS1D `work.html`",
  "- 대조 사진: shots/work-compare-1366.png · shots/work-compare-2560.png",
  "- 시안: 없음 — 기존 화면의 간격만 고침",
  "",
  "### 문장 근거",
  "",
  "새 문장 없음 — 간격만 고침",
  "",
  "### 지적과 처리",
  "",
  "지적 없음",
].join("\n");

const STRUCTURE_REVIEW = ["## 컴포넌트 구조 리뷰", "", "- 구조 변경: 없음 — 줄 간격만 고침"].join("\n");
const SPACING_DIFF = [
  `diff --git a/${SCREEN_CHANGE[0]} b/${SCREEN_CHANGE[0]}`,
  `--- a/${SCREEN_CHANGE[0]}`,
  `+++ b/${SCREEN_CHANGE[0]}`,
  "@@ -9 +9 @@",
  "-    <li className='gap-2'>",
  "+    <li className='gap-3'>",
].join("\n");
const withDiff = (diff) => STRUCTURE_GATES.map((gate) => ({ gate, diff }));

test("본문 파일에 디자인 리뷰와 구조 리뷰 절을 채우면 열고, 이미 연 PR이면 본문을 바꾸는 단계를 더한다", () => {
  const extraBody = `${DESIGN_REVIEW}\n\n${STRUCTURE_REVIEW}`;
  const plan = planPullRequest({
    branch: "feat/50-work-row",
    subject: "제목",
    changedPaths: SCREEN_CHANGE,
    extraBody,
    structureReviews: withDiff(SPACING_DIFF),
  });

  assert.equal(plan.ok, true);
  assert.deepEqual(plan.steps.map((step) => step.label), ["push", "create", "edit-body", "board", "auto-merge"]);
  const body = plan.steps[1].args.at(-1);
  assert.match(body, /^Closes #50$/mu);
  assert.match(body, /## 디자인 리뷰/u);
});

test("부품을 바꾼 가지는 구조 리뷰 절이 없으면 멈추고, 디자인 리뷰도 모자라면 둘을 한 번에 알린다", () => {
  const base = { branch: "feat/50-work-row", subject: "제목", changedPaths: SCREEN_CHANGE, structureReviews: withDiff(SPACING_DIFF) };
  const onlyDesign = planPullRequest({ ...base, extraBody: DESIGN_REVIEW });
  assert.equal(onlyDesign.ok, false);
  assert.match(onlyDesign.message, /컴포넌트 구조 리뷰/u);
  assert.match(onlyDesign.message, /--body-file/u);

  const neither = planPullRequest(base);
  assert.match(neither.message, /## 디자인 리뷰/u);
  assert.match(neither.message, /## 컴포넌트 구조 리뷰/u);
});

test("구조 리뷰 게이트가 병합되기 전에 연 PR은 구조 리뷰 절 없이도 본문을 고칠 수 있다", () => {
  const plan = planPullRequest({
    branch: "feat/50-work-row",
    subject: "제목",
    changedPaths: SCREEN_CHANGE,
    extraBody: DESIGN_REVIEW,
    structureReviews: [],
  });

  assert.equal(plan.ok, true);
});

test("서버 운영 파일을 바꾼 가지는 서버 구조 리뷰 절이 없으면 멈추고, 화면까지 바꿨으면 모자란 절을 한 번에 알린다", () => {
  const server = "apps/server/src/modules/procurement/auction-item-cells/auction-item-cells.module.ts";
  const onlyServer = planPullRequest({ branch: "feat/50-item-cells", subject: "제목", changedPaths: [server] });
  assert.equal(onlyServer.ok, false);
  assert.match(onlyServer.message, /## 서버 구조 리뷰/u);
  assert.doesNotMatch(onlyServer.message, /컴포넌트 구조 리뷰/u);

  const both = planPullRequest({ branch: "feat/50-item-cells", subject: "제목", changedPaths: [server, ...SCREEN_CHANGE] });
  assert.match(both.message, /## 서버 구조 리뷰/u);
  assert.match(both.message, /## 컴포넌트 구조 리뷰/u);
});

test("화면을 안 바꾼 가지는 본문 파일 없이 연다", () => {
  const plan = planPullRequest({ branch: "chore/9-docs", subject: "제목", changedPaths: ["docs/adr/README.md"] });

  assert.equal(plan.ok, true);
});

test("인자에서 본문 파일과 자동 병합 여부를 읽고, 잘못 적은 옵션은 원격에 닿기 전에 거절한다", () => {
  assert.deepEqual(optionsFromArgs(["--", "--body-file", "pr.md"]), { bodyFile: "pr.md", autoMerge: true });
  assert.deepEqual(optionsFromArgs(["--no-auto-merge"]), { bodyFile: null, autoMerge: false });
  assert.throws(() => optionsFromArgs(["--body-file"]), /경로/u);
  for (const typo of ["--no-automerge", "--help", "pr.md"]) assert.throws(() => optionsFromArgs([typo]), /모르는 인자입니다.*\n쓰는 법/u);
});

test("사람이 먼저 볼 PR은 자동 병합을 켜지 않고 본문도 그렇게 말한다", () => {
  const plan = planPullRequest({ branch: "chore/1283-session", subject: "제목", autoMerge: false });
  assert.deepEqual(plan.steps.map((step) => step.label), ["push", "create", "board"]);
  assert.match(plan.steps[1].args.at(-1), /자동 병합은 켜지 않았습니다/u);
});

test("보드를 못 바꿔도 멈추지 않고 어느 카드를 옮겨야 하는지 경고한다", async () => {
  const step = { label: "board", issue: 7, status: "리뷰" };
  const warnings = [];
  const moved = [];
  await moveCardOrWarn(step, { cwd: ".", move: async (request) => moved.push(request), warn: (text) => warnings.push(text) });
  assert.deepEqual([moved, warnings], [[{ issue: 7, status: "리뷰", cwd: "." }], []]);
  await moveCardOrWarn(step, { cwd: ".", move: async () => { throw new Error("권한 없음\n자세한 줄"); }, warn: (text) => warnings.push(text) });
  assert.match(warnings[0], /issue #7을 보드의 '리뷰'로 옮기지 못했습니다.*\(권한 없음\)\n$/u);
});

test("운영 시험이 필요한 마이그레이션의 커밋된 기록이 없으면 원격에 닿기 전에 멈추고 만들 명령을 보인다(ADR 0130)", async () => {
  const migrations = [{ path: "packages/db/drizzle/20991231000200_drop_old/migration.sql", sql: `DROP TABLE "core"."old";` }];
  const safety = await judgeMigrationSafety({ migrations });
  const migrationProof = judgeMigrationProof({ safety, migrations, recordOf: () => null, now: Date.parse("2026-12-21T16:00+09:00") });
  const plan = planPullRequest({ branch: "feat/851-migration-proof", subject: "제목", migrationProof });

  assert.equal(plan.ok, false);
  assert.match(plan.message, /packages\/db\/migration-rehearsals\/20991231000200_drop_old\.json/u);
  assert.match(plan.message, /pnpm workflow:migration-rehearsal -- script 20991231000200_drop_old/u);
});

test("cli.mjs가 정적으로 닿는 모듈은 파서(libpg-query) 사슬을 정적으로 import하지 않는다 — 의존성 없이 도는 workflow:argo-smoke가 깨진다", () => {
  const here = dirname(fileURLToPath(import.meta.url));
  for (const file of ["cli.mjs", "pull-request.mjs", "migration-proof.mjs", "migration-rehearsal.mjs", "design-review.mjs", "structure-review.mjs", "server-structure-review.mjs", "structure-gate.mjs", "review-record.mjs"]) {
    const source = readFileSync(join(here, file), "utf8");
    assert.doesNotMatch(source, /^import [^;]*from "(\.\/migration-(range|safety)\.mjs|libpg-query)";/mu, file);
  }
});
