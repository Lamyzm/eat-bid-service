import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  DESIGN_SKILLS,
  GATE_PULL_REQUEST,
  SECTION_HEADING,
  SENTENCE_GATE_PULL_REQUEST,
  WIDTH_GATE_PULL_REQUEST,
  appliesByOpenedTime,
  describeVerdict,
  isScreenPath,
  judgeDesignReview,
} from "./design-review.mjs";

const SCREEN = ["apps/web/src/app/(workspace)/work/_ui/work-row.tsx"];

const EVIDENCE = [
  "### 문장 근거",
  "",
  "| 우리 문장 | 자리 | 국내 서비스의 실제 문장 | 출처 |",
  "|---|---|---|---|",
  "| 결과를 불러오지 못했어요 | 결과 화면 오류 | 정보를 불러오지 못했어요 | 서비스 앱 · 내역 화면 · shots/ref.png |",
];

function filledSection(overrides = {}, evidence = EVIDENCE) {
  const fields = {
    "참고 조사": "https://claude.ai/artifacts/research — 토스증권 호가 화면의 풀이 → 금액 하나를 크게",
    리뷰어: "새 서브에이전트(구현 세션과 다른 문맥)",
    "독립 리뷰 회차": "2",
    "ext-interfaces": "고침 — 숫자 폭 tabular-nums",
    "ext-ui-ux-pro-max": "통과",
    "web-design-guidelines": "통과",
    "eatbid-web-accessibility": "고침 — 표 머리글 scope",
    "ext-korean-humanizer": "해당 없음 — 글을 바꾸지 않음",
    "소리 내 읽기": "통과 — 근거 표의 문장 하나",
    "스크린샷(PC 1366×768)": "F:/eatbid-local/shots/work-1366.png",
    "스크린샷(넓은 폭)": "F:/eatbid-local/shots/work-2560.png · work-3840.png",
    꼴: "흐름 — 마감 시각 순서로 읽는 목록, 넓으면 줄기로 나눔",
    시안: "https://claude.ai/artifacts/abc",
    ...overrides,
  };
  const lines = Object.entries(fields)
    .filter(([, value]) => value !== null)
    .map(([label, value]) => `- ${DESIGN_SKILLS.includes(label) ? `\`${label}\`` : label}: ${value}`);
  return [
    "Closes #1",
    "",
    SECTION_HEADING,
    "",
    ...lines,
    "",
    ...evidence,
    "",
    "### 지적과 처리",
    "",
    "| 회차 | 스킬·리뷰 | 지적 | 막음 | 처리 |",
    "|---|---|---|---|---|",
    "| 1 | ext-interfaces | 금액 숫자 폭이 흔들림 | 막음 | tabular-nums로 고침 |",
    "",
    "## 위험과 unknown",
    "",
    "- 없음",
  ].join("\n");
}

test("화면 경로는 Web 화면·_ui·확장 패널·화면 글 사전이고 시험과 표본은 빠진다", () => {
  for (const path of [
    "apps/web/src/app/page.tsx",
    "apps/web/src/app/(auth)/login/_ui/login-form.tsx",
    "apps/web/src/app/(workspace)/work/_ui/pick-words.ts",
    "apps/web/src/shared/ui/button.tsx",
    "apps/web/src/styles/themes/eatbid.css",
    "apps/extension/src/panel/render.ts",
    "apps/extension/src/panel/panel.css",
    "apps/extension/src/entrypoints/sidepanel/index.html",
    "packages/state-words/src/pass-status.ts",
  ]) {
    assert.equal(isScreenPath(path), true, path);
  }
  for (const path of [
    "apps/web/src/app/(workspace)/work/_ui/work-row.test.tsx",
    "apps/web/e2e/today.spec.ts",
    "apps/web/src/api/auctions/server.ts",
    "apps/web/src/entities/rate-chart/__fixtures__/chart.tsx",
    "apps/extension/src/panel/tokens.test.ts",
    "apps/extension/src/judge/panel-view.ts",
    "packages/state-words/src/copy.test.ts",
    "apps/server/src/main.ts",
    "docs/product/ui-words.md",
  ]) {
    assert.equal(isScreenPath(path), false, path);
  }
});

test("화면 파일이 안 바뀐 PR과 시험만 바꾼 PR은 본문을 보지 않고 통과한다", () => {
  for (const changedPaths of [
    ["apps/server/src/main.ts", "docs/adr/README.md"],
    ["apps/web/src/app/(workspace)/work/_ui/work-row.test.tsx", "apps/web/e2e/today.spec.ts"],
  ]) {
    const verdict = judgeDesignReview({ changedPaths, body: "" });
    assert.equal(verdict.applies, false);
    assert.equal(verdict.ok, true);
  }
});

test("화면을 바꿨는데 디자인 리뷰 절이 없으면 막는다", () => {
  const verdict = judgeDesignReview({ changedPaths: SCREEN, body: "Closes #1\n\n## 검증\n- pnpm test" });

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems[0], /디자인 리뷰/u);
});

test("스킬 다섯·회차·리뷰어·스크린샷·시안·지적 표가 다 있으면 통과한다", () => {
  const verdict = judgeDesignReview({ changedPaths: SCREEN, body: filledSection() });

  assert.deepEqual(verdict.problems, []);
  assert.equal(verdict.ok, true);
});

test("템플릿을 비운 채 두면 줄마다 무엇이 비었는지 알려 준다", () => {
  const template = readFileSync(new URL("../../.github/PULL_REQUEST_TEMPLATE.md", import.meta.url), "utf8");
  const verdict = judgeDesignReview({ changedPaths: SCREEN, body: template });

  assert.equal(verdict.ok, false);
  const joined = verdict.problems.join("\n");
  for (const label of ["참고 조사", "리뷰어", "독립 리뷰 회차", ...DESIGN_SKILLS, "소리 내 읽기", "문장 근거", "스크린샷", "시안", "지적과 처리"]) {
    assert.match(joined, new RegExp(label.replace(/[()]/gu, "\\$&"), "u"), label);
  }
});

test("스킬 줄 하나가 빠지거나 정해진 결과로 시작하지 않으면 그 스킬 이름으로 막는다", () => {
  const missing = judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "web-design-guidelines": null }) });
  assert.equal(missing.ok, false);
  assert.match(missing.problems.join("\n"), /web-design-guidelines/u);

  const vague = judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "ext-interfaces": "봤음" }) });
  assert.equal(vague.ok, false);
  assert.match(vague.problems.join("\n"), /ext-interfaces/u);
});

test("해당 없음에는 까닭이 붙어야 한다", () => {
  const verdict = judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "ext-korean-humanizer": "해당 없음" }) });

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems.join("\n"), /까닭/u);
});

test("독립 리뷰 회차가 0이거나 숫자가 아니면 막는다", () => {
  for (const rounds of ["0", "<회차>", ""]) {
    const verdict = judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "독립 리뷰 회차": rounds }) });
    assert.equal(verdict.ok, false, rounds);
    assert.match(verdict.problems.join("\n"), /회차/u);
  }
});

test("참고 조사는 링크가 하나 이상 있거나 까닭이 붙은 해당 없음이어야 한다", () => {
  const judge = (value) => judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "참고 조사": value }) });
  assert.equal(judge("https://toss.im/design → 숫자 하나를 크게").ok, true);
  assert.equal(judge("해당 없음 — 기존 화면의 버튼 문구만 고침").ok, true);
  assert.equal(judge("해당 없음").ok, false);
  assert.equal(judge("토스증권을 봤음").ok, false);
  assert.match(judge(null).problems.join("\n"), /참고 조사/u);
});

test("시안은 링크이거나 까닭이 붙은 없음이어야 한다", () => {
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ 시안: "없음 — 기존 화면의 낱말만 바꿈" }) }).ok, true);
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ 시안: "없음" }) }).ok, false);
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ 시안: "F:/local/mock.html" }) }).ok, false);
});

test("지적 표가 머리만 있으면 막고 지적 없음이라고 적으면 통과한다", () => {
  const headerOnly = filledSection().replace("| 1 | ext-interfaces | 금액 숫자 폭이 흔들림 | 막음 | tabular-nums로 고침 |\n", "");
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: headerOnly }).ok, false);

  const none = headerOnly.replace("### 지적과 처리\n", "### 지적과 처리\n\n지적 없음\n");
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: none }).ok, true);
});

test("뒤따르는 다른 절의 줄은 디자인 리뷰 절의 값으로 읽지 않는다", () => {
  const body = filledSection({ "스크린샷(PC 1366×768)": "" }) + "\n- 스크린샷(PC 1366×768): 다른 절의 값";

  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body }).ok, false);
});

test("소리 내 읽기 줄은 정해진 결과로 시작하고 해당 없음에는 까닭이 붙어야 한다", () => {
  const judge = (value) => judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "소리 내 읽기": value }) });
  assert.equal(judge("고침 — '합쳐 셈'을 다시 씀").ok, true);
  assert.equal(judge("해당 없음 — 색만 바꿈").ok, true);
  assert.equal(judge("해당 없음").ok, false);
  assert.equal(judge("봤음").ok, false);
  assert.match(judge(null).problems.join("\n"), /소리 내 읽기/u);
});

test("문장 근거 표는 네 칸이 다 찬 줄이 있거나 까닭이 붙은 새 문장 없음이어야 한다", () => {
  const judge = (evidence) => judgeDesignReview({ changedPaths: SCREEN, body: filledSection({}, evidence) });
  const head = ["### 문장 근거", "", "| 우리 문장 | 자리 | 국내 서비스의 실제 문장 | 출처 |", "|---|---|---|---|"];

  assert.equal(judge(["### 문장 근거", "", "새 문장 없음 — 간격만 고침"]).ok, true);
  assert.equal(judge(["### 문장 근거", "", "- 새 문장 없음 — 색만 바꿈"]).ok, true);
  assert.equal(judge(["### 문장 근거", "", "새 문장 없음"]).ok, false);
  assert.equal(judge([...head, "| 결과를 불러오지 못했어요 | 결과 화면 | | |"]).ok, false);
  assert.equal(judge([...head, "| <우리 문장> | <자리> | <실제 문장> | <출처> |"]).ok, false);
  assert.equal(judge(head).ok, false);
  const missing = judge([]);
  assert.equal(missing.ok, false);
  assert.match(missing.problems.join("\n"), /문장 근거/u);
});

test("문장 근거 칸을 들여온 PR 병합 전에 연 화면 PR은 옛 칸만으로 판정한다", () => {
  const old = filledSection({ "소리 내 읽기": null }, []);
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: old, sentenceEvidence: false }).ok, true);
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: old }).ok, false);

  const gateMergedAt = "2026-12-11T03:00:00Z";
  const opened = (pullRequestNumber, createdAt) =>
    appliesByOpenedTime({ pullRequestNumber, createdAt, gateMergedAt, gatePullRequest: SENTENCE_GATE_PULL_REQUEST });
  assert.equal(opened(475, "2026-12-10T09:00:00Z"), false);
  assert.equal(opened(490, "2026-12-11T04:00:00Z"), true);
  assert.equal(opened(SENTENCE_GATE_PULL_REQUEST, "2026-12-10T09:00:00Z"), true);
});

test("게이트 병합 전에 연 PR은 건너뛰고 그 뒤에 연 PR과 게이트 PR 자신은 적용한다", () => {
  const gateMergedAt = "2026-12-10T03:00:00Z";
  assert.equal(appliesByOpenedTime({ pullRequestNumber: 432, createdAt: "2026-12-09T10:00:00Z", gateMergedAt }), false);
  assert.equal(appliesByOpenedTime({ pullRequestNumber: 440, createdAt: "2026-12-10T03:00:01Z", gateMergedAt }), true);
  assert.equal(appliesByOpenedTime({ pullRequestNumber: GATE_PULL_REQUEST, createdAt: "2026-12-09T10:00:00Z", gateMergedAt }), true);
  assert.equal(appliesByOpenedTime({ pullRequestNumber: 441, createdAt: "2026-12-09T10:00:00Z", gateMergedAt: "" }), true);
});

test("판정 글은 바뀐 화면 파일과 모자란 줄을 함께 말한다", () => {
  const verdict = judgeDesignReview({ changedPaths: SCREEN, body: "" });
  const text = describeVerdict(verdict);

  assert.match(text, /work-row\.tsx/u);
  assert.match(text, /PULL_REQUEST_TEMPLATE/u);
});

test("꼴 줄은 흐름·판·해당 없음 가운데 하나와 까닭을 요구한다", () => {
  const judge = (form) => judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ 꼴: form }) });
  assert.equal(judge("판 — 요약·그림·표 판이 폭을 나눠 씀").ok, true);
  assert.equal(judge("해당 없음 — 문구만 고침").ok, true);
  assert.equal(judge("흐름").ok, false);
  assert.equal(judge("가운데 정렬 — 넓으면 가운데").ok, false);
  const missing = judge(null);
  assert.equal(missing.ok, false);
  assert.match(missing.problems.join("\n"), /꼴/u);
});

test("넓은 폭 스크린샷 줄은 경로·링크나 까닭 붙은 해당 없음을 요구한다", () => {
  const judge = (wide) =>
    judgeDesignReview({ changedPaths: SCREEN, body: filledSection({ "스크린샷(넓은 폭)": wide }) });
  assert.equal(judge("https://claude.ai/artifact/shots — 2560·3840").ok, true);
  assert.equal(judge("해당 없음 — 화면 배치를 바꾸지 않음").ok, true);
  assert.equal(judge("해당 없음").ok, false);
  assert.equal(judge(null).ok, false);
});

test("꼴·넓은 폭 칸을 들여온 PR 병합 전에 연 화면 PR은 그 둘을 빼고 판정한다", () => {
  const old = filledSection({ 꼴: null, "스크린샷(넓은 폭)": null });
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: old, widthEvidence: false }).ok, true);
  assert.equal(judgeDesignReview({ changedPaths: SCREEN, body: old }).ok, false);
  const gateMergedAt = "2026-12-17T03:00:00Z";
  const opened = (pullRequestNumber, createdAt) =>
    appliesByOpenedTime({ pullRequestNumber, createdAt, gateMergedAt, gatePullRequest: WIDTH_GATE_PULL_REQUEST });
  assert.equal(opened(972, "2026-12-16T09:00:00Z"), false);
  assert.equal(opened(980, "2026-12-17T04:00:00Z"), true);
  assert.equal(opened(WIDTH_GATE_PULL_REQUEST, "2026-12-16T09:00:00Z"), true);
});
