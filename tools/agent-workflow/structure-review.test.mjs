import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  STRUCTURE_DIFF_ARGS,
  STRUCTURE_GATE_PULL_REQUEST,
  STRUCTURE_HEADING,
  STRUCTURE_LABELS,
  describeStructureVerdict,
  isStructurePath,
  judgeStructureReview,
  structuralSignals,
} from "./structure-review.mjs";
import { appliesByOpenedTime } from "./review-record.mjs";

const PART = "apps/web/src/app/(workspace)/results/_mine/components/mine-table.tsx";
const CHANGED = [PART];

const FILLED = {
  리뷰어: "새 서브에이전트(구현 세션과 다른 문맥)",
  회차: "2",
  "책임 분리(네 층)": "고침 — 표가 하던 판정을 utils/present-mine.ts로 뺌",
  "상태의 주인": "통과 — 기간은 주소, 펼침은 줄 하나",
  "한곳에 몰린 컴포넌트·훅": "통과",
  "그리기만 하는 부품": "통과",
  "상태 공유(합성·compound·Provider)": "해당 없음 — 부모와 자식 한 겹이라 props로 충분",
  "폴더를 지울 때 고칠 바깥 파일": "통과 — 2곳(load-results.ts, results-screen.tsx)",
  "shadcn 부품": "통과",
  "읽은 것": "eatbid-component-design, ext-toss-frontend-fundamentals(FF-R1·FF-K3), vercel-composition-patterns",
};

const FINDINGS = [
  "### 지적과 처리",
  "",
  "| 회차 | 근거 | 지적 | 막음 | 처리 |",
  "|---|---|---|---|---|",
  "| 1 | FF-R1 | 표가 상태 판정까지 함 | 막음 | utils로 뺌 |",
];

function filledBody(overrides = {}, findings = FINDINGS) {
  const lines = Object.entries({ ...FILLED, ...overrides })
    .filter(([, value]) => value !== null)
    .map(([label, value]) => `- ${label}: ${value}`);
  return ["Closes #1", "", STRUCTURE_HEADING, "", ...lines, "", ...findings, "", "## 위험과 unknown", "", "- 없음"].join("\n");
}

/** `git diff -U0 --no-renames`가 내는 꼴로 파일 하나의 diff를 만든다. */
function fileDiff(path, added, { created = false, removed = [] } = {}) {
  return [
    `diff --git a/${path} b/${path}`,
    ...(created ? ["new file mode 100644"] : []),
    "index 1111111..2222222 100644",
    created ? "--- /dev/null" : `--- a/${path}`,
    `+++ b/${path}`,
    "@@ -10 +10 @@",
    ...removed.map((line) => `-${line}`),
    ...added.map((line) => `+${line}`),
  ].join("\n");
}

const judge = (overrides, findings) => judgeStructureReview({ changedPaths: CHANGED, body: filledBody(overrides, findings) });

test("대상은 Web 부품과 use-* 훅, 확장 패널이고 시험·표본·css·화면 계산 파일은 빠진다", () => {
  for (const path of [
    PART,
    "apps/web/src/shared/ui/button.tsx",
    "apps/web/src/app/(workspace)/work/_list/hooks/use-work-board.ts",
    "apps/extension/src/panel/render.ts",
    "apps/extension/src/entrypoints/sidepanel/main.ts",
  ]) {
    assert.equal(isStructurePath(path), true, path);
  }
  for (const path of [
    "apps/web/src/app/(workspace)/results/_mine/components/mine-table.test.tsx",
    "apps/web/src/app/(workspace)/work/_list/hooks/use-work-board.test.ts",
    "apps/web/src/entities/rate-chart/__fixtures__/chart.tsx",
    "apps/web/src/app/(workspace)/results/_mine/utils/present-mine.ts",
    "apps/web/src/styles/themes/eatbid.css",
    "apps/extension/src/panel/panel.css",
    "apps/extension/src/panel/tokens.test.ts",
    "apps/web/e2e/today.spec.ts",
    "apps/server/src/user-reader.ts",
  ]) {
    assert.equal(isStructurePath(path), false, path);
  }
});

test("부품·훅을 안 바꾼 PR과 시험만 바꾼 PR은 본문을 보지 않고 통과한다", () => {
  for (const changedPaths of [
    ["apps/server/src/main.ts", "docs/adr/README.md"],
    ["apps/web/src/app/(workspace)/results/_mine/components/mine-table.test.tsx", "apps/web/e2e/today.spec.ts"],
  ]) {
    const verdict = judgeStructureReview({ changedPaths, body: "" });
    assert.equal(verdict.applies, false);
    assert.equal(verdict.ok, true);
  }
});

test("부품을 바꿨는데 컴포넌트 구조 리뷰 절이 없으면 막는다", () => {
  const verdict = judgeStructureReview({ changedPaths: CHANGED, body: "Closes #1\n\n## 디자인 리뷰\n\n- 리뷰어: 새 세션" });

  assert.equal(verdict.ok, false);
  assert.match(verdict.problems[0], /컴포넌트 구조 리뷰/u);
});

test("칸이 다 차고 지적 표에 한 줄이 있으면 통과한다", () => {
  const verdict = judge();

  assert.deepEqual(verdict.problems, []);
  assert.equal(verdict.ok, true);
});

test("템플릿을 비운 채 두면 칸마다 무엇이 비었는지 알려 준다", () => {
  const template = readFileSync(new URL("../../.github/PULL_REQUEST_TEMPLATE.md", import.meta.url), "utf8");
  const verdict = judgeStructureReview({ changedPaths: CHANGED, body: template });

  assert.equal(verdict.ok, false);
  const joined = verdict.problems.join("\n");
  for (const label of [...Object.keys(FILLED), "지적과 처리"]) assert.equal(joined.includes(label), true, label);
  assert.equal(template.includes(STRUCTURE_HEADING), true);
});

test("구조 칸 일곱은 통과·고침·까닭 붙은 해당 없음으로 시작해야 한다", () => {
  assert.equal(STRUCTURE_LABELS.length, 7);
  for (const label of STRUCTURE_LABELS) {
    for (const value of [null, "", "봤음", "해당 없음", "해당 없음 — <까닭>"]) {
      const verdict = judge({ [label]: value });
      assert.equal(verdict.ok, false, `${label}: ${value}`);
      assert.equal(verdict.problems.join("\n").includes(label), true, label);
    }
    assert.equal(judge({ [label]: "해당 없음 — 문구만 고침" }).ok, true, label);
  }
});

test("폴더를 지울 때 고칠 바깥 파일은 통과·고침이면 몇 곳인지 숫자를 적어야 한다", () => {
  const label = "폴더를 지울 때 고칠 바깥 파일";

  assert.equal(judge({ [label]: "통과 — 문제없음" }).ok, false);
  assert.match(judge({ [label]: "통과 — 문제없음" }).problems.join("\n"), /report:web-complexity -- --folders/u);
  assert.equal(judge({ [label]: "고침 — 5곳에서 2곳으로 줄임" }).ok, true);
  assert.equal(judge({ [label]: "통과 — 0곳" }).ok, true);
});

test("읽은 것에 세 스킬이 모두 없으면 빠진 스킬 이름으로 막는다", () => {
  const missing = judge({ "읽은 것": "eatbid-component-design, REVIEW.md" });
  assert.equal(missing.ok, false);
  assert.match(missing.problems.join("\n"), /ext-toss-frontend-fundamentals.*vercel-composition-patterns/u);
  assert.doesNotMatch(missing.problems.join("\n"), /`eatbid-component-design`/u);

  assert.equal(judge({ "읽은 것": "세 스킬 모두" }).ok, false);
  assert.equal(judge({ "읽은 것": null }).ok, false);
});

test("읽은 것은 줄을 나눈 목록으로 적어도 읽는다", () => {
  const nested = ["", "  - `eatbid-component-design`", "  - `ext-toss-frontend-fundamentals` FF-K3", "  - `vercel-composition-patterns`"].join("\n");

  assert.equal(judge({ "읽은 것": nested }).ok, true);
});

test("설명 주석 안의 스킬 이름과 칸은 값으로 읽지 않는다", () => {
  const body = filledBody({ "읽은 것": "<!-- eatbid-component-design ext-toss-frontend-fundamentals vercel-composition-patterns -->" });
  assert.equal(judgeStructureReview({ changedPaths: CHANGED, body }).ok, false);

  const hidden = filledBody().replace(STRUCTURE_HEADING, `${STRUCTURE_HEADING}\n<!--`).replace("## 위험과 unknown", "-->\n\n## 위험과 unknown");
  assert.equal(judgeStructureReview({ changedPaths: CHANGED, body: hidden }).ok, false);
});

test("코드로 적은 주석 표시는 뒤의 절을 가리지 않는다", () => {
  for (const note of ["```html\n<!-- 닫지 않은 주석\n```", "`<!--`로 열고 다음 문단에서 `-->`로 닫는다"]) {
    const verdict = judgeStructureReview({ changedPaths: CHANGED, body: `${note}\n\n${filledBody()}` });
    assert.deepEqual(verdict.problems, [], note);
  }
});

test("회차가 0이거나 숫자가 아니거나 리뷰어가 비면 막는다", () => {
  for (const rounds of ["0", "<회차>", "", null]) assert.match(judge({ 회차: rounds }).problems.join("\n"), /회차/u);
  assert.match(judge({ 리뷰어: "" }).problems.join("\n"), /리뷰어/u);
});

test("디자인 리뷰 절의 리뷰어와 지적 표를 구조 리뷰의 것으로 읽지 않는다", () => {
  const design = ["## 디자인 리뷰", "", "- 리뷰어: 디자인을 본 세션", "", ...FINDINGS, ""].join("\n");
  const body = `${design}\n${filledBody({ 리뷰어: null }, [])}`;
  const joined = judgeStructureReview({ changedPaths: CHANGED, body }).problems.join("\n");

  assert.match(joined, /리뷰어/u);
  assert.match(joined, /지적과 처리/u);
});

test("지적이 없으면 지적 없음 한 줄로 표를 대신한다", () => {
  assert.equal(judge({}, ["### 지적과 처리", "", "지적 없음"]).ok, true);
  assert.equal(judge({}, FINDINGS.slice(0, 4)).ok, false);
  assert.equal(judge({}, []).ok, false);
});

test("지적마다 처리를 적지 않으면 몇 번째 지적인지 짚어 막는다", () => {
  const table = (...rows) => [...FINDINGS.slice(0, 4), ...rows];
  const done = "| 1 | FF-R1 | 표가 상태 판정까지 함 | 막음 | utils로 뺌 |";

  for (const open of ["| 1 | FF-K1 | 훅 하나가 둘을 함 | 예 |  |", "| 1 | FF-K1 | 훅 하나가 둘을 함 | 예 | — |", "| 1 | FF-K1 | 훅 하나가 둘을 함 | 예 |"]) {
    const verdict = judge({}, table(done, open));
    assert.equal(verdict.ok, false, open);
    assert.equal(verdict.problems.length, 1, open);
    assert.match(verdict.problems[0], /2번째 지적.*훅 하나가 둘을 함.*처리/u);
  }
  assert.equal(judge({}, table("| 1 | FF-K1 | 훅 하나가 둘을 함 | 예 |  |", "| 2 | FF-K2 | 규칙이 두 벌 | 아니오 |  |")).problems.length, 2);
  assert.match(judge({}, ["### 지적과 처리", "", "| 회차 | 지적 |", "|---|---|", "| 1 | 훅 하나가 둘을 함 |"]).problems.join("\n"), /`처리` 열/u);
});

test("지적 없음 뒤에 다른 지적을 이어 적거나 칸 안 세로줄 때문에 칸이 밀린 줄도 막는다", () => {
  const joined = judge({}, [...FINDINGS, "| 2 | 전체 | 막는 지적 없음. NIT 2건: 훅 이름, 중복 prop | 아니오 |  |"]);
  assert.match(joined.problems.join("\n"), /2번째 지적.*`처리`가 비었습니다/u);

  const shifted = judge({}, [...FINDINGS, "| 2 | FF-P2 | 반환형이 `Row | null` | 예 |  |"]);
  assert.match(shifted.problems.join("\n"), /2번째 지적.*칸이 머리보다 많습니다/u);
});

test("지적이 없던 회차를 표 줄로 적거나 칸 안에 세로줄을 적은 표는 통과한다", () => {
  const table = (...rows) => [...FINDINGS, ...rows];

  assert.deepEqual(judge({}, table("| 2 | 전체 | 지적 없음 | — | — |", "| 3 | 전체 | **막는 지적 없음.** | 아니오 | — |")).problems, []);
  assert.deepEqual(judge({}, table("| 2 | FF-P2 | 반환형이 `Row \\| null`과 섞임 | 아니오 | 한 꼴로 맞춤 |")).problems, []);
  assert.deepEqual(judge({}, table("|  |  |  |  |  |")).problems, []);
  assert.deepEqual(judge({}, ["### 지적과 처리", "", "| 지적 | 처리 |", "| :--- | ---: |", "| 훅 하나가 둘을 함 | 나눔 |"]).problems, []);
});

const ONE_LINE = ["Closes #1", "", STRUCTURE_HEADING, "", "- 구조 변경: 없음 — 표 머리 문구만 고침"].join("\n");

test("글자와 클래스만 바꾼 PR은 구조 변경 없음 한 줄로 통과한다", () => {
  const diff = fileDiff(PART, ["          <TableHead className='w-24 text-label'>넣은 값</TableHead>", "      aria-label='결과 표'"], {
    removed: ["          <TableHead>투찰 값</TableHead>"],
  });
  const verdict = judgeStructureReview({ changedPaths: CHANGED, body: ONE_LINE, diff });

  assert.deepEqual(verdict.problems, []);
});

test("파일을 지우기만 한 PR도 한 줄로 통과한다", () => {
  const diff = [
    `diff --git a/${PART} b/${PART}`,
    "deleted file mode 100644",
    "index 1111111..0000000",
    `--- a/${PART}`,
    "+++ /dev/null",
    "@@ -1,2 +0,0 @@",
    "-import { useState } from 'react';",
    "-export function MineTable() {}",
  ].join("\n");

  assert.equal(judgeStructureReview({ changedPaths: CHANGED, body: ONE_LINE, diff }).ok, true);
});

test("한 줄로 적었는데 새 파일·훅·import·부품·props가 더해졌으면 그 파일을 짚어 막는다", () => {
  for (const [name, diff] of [
    ["새 파일", fileDiff(PART, ["<p>글</p>"], { created: true })],
    ["훅", fileDiff(PART, ["  const [open, setOpen] = useState(false);"])],
    ["import", fileDiff(PART, ["import { Button } from '@/shared/ui/button';"])],
    ["부품", fileDiff(PART, ["export function MineRow({ row }: { row: Row }) {"])],
    ["화살표 함수", fileDiff(PART, ["const MineRow = ({ row }: Props) => ("])],
    ["props", fileDiff(PART, ["  readonly compact?: boolean;"])],
  ]) {
    const verdict = judgeStructureReview({ changedPaths: CHANGED, body: ONE_LINE, diff });
    assert.equal(verdict.ok, false, name);
    assert.equal(verdict.problems.join("\n").includes(PART), true, name);
  }
});

test("구조 변경 없음에는 까닭이 있어야 하고 diff를 읽지 못하면 한 줄을 받지 않는다", () => {
  const diff = fileDiff(PART, ["<p>글</p>"]);
  const bare = ONE_LINE.replace(" — 표 머리 문구만 고침", "");

  assert.equal(judgeStructureReview({ changedPaths: CHANGED, body: bare, diff }).ok, false);
  assert.equal(judgeStructureReview({ changedPaths: CHANGED, body: ONE_LINE }).ok, false);
});

test("일곱 칸을 모두 해당 없음으로 적으면 한 줄 기록처럼 diff와 대조한다", () => {
  const body = filledBody(Object.fromEntries(STRUCTURE_LABELS.map((label) => [label, "해당 없음 — 구조와 무관"])));
  const judgeAll = (diff) => judgeStructureReview({ changedPaths: CHANGED, body, diff });

  assert.equal(judgeAll(fileDiff(PART, ["<p>글</p>"])).ok, true);
  const hidden = judgeAll(fileDiff(PART, ["  const [open, setOpen] = useState(false);"]));
  assert.equal(hidden.ok, false);
  assert.match(hidden.problems.join("\n"), /모두 `해당 없음`.*mine-table\.tsx.*훅 호출/u);
  assert.equal(judgeAll(null).ok, false);

  const answered = filledBody({ "책임 분리(네 층)": "해당 없음 — 문구만 고침" });
  const diff = fileDiff(PART, ["  const [open, setOpen] = useState(false);"]);
  assert.equal(judgeStructureReview({ changedPaths: CHANGED, body: answered, diff }).ok, true);
});

test("개인 git 설정이 경로 머리를 바꿔도 diff에서 파일을 찾는다", () => {
  const config = ["-c", "diff.noprefix=true", "-c", "diff.mnemonicPrefix=true"];
  const result = spawnSync("git", [...config, ...STRUCTURE_DIFF_ARGS, "--no-index", "package.json", "AGENTS.md"], {
    cwd: new URL("../../", import.meta.url),
    encoding: "utf8",
  });

  assert.match(result.stdout, /^\+\+\+ b\/AGENTS\.md$/mu);
});

test("구조 신호는 대상 파일의 더한 코드만 보고 주석·시험·대상 밖 파일은 보지 않는다", () => {
  assert.deepEqual(structuralSignals(fileDiff(PART, ["  // useState로 바꾸지 않는다", "   * import 순서는 그대로 둔다"])), []);
  assert.deepEqual(structuralSignals(fileDiff(PART.replace(".tsx", ".test.tsx"), ["import { test } from 'bun:test';"])), []);
  assert.deepEqual(structuralSignals(fileDiff("apps/server/src/main.ts", ["import { a } from './a';"])), []);

  const two = [fileDiff(PART, ["import a from './a';", "const x = useA();"]), fileDiff("apps/web/src/shared/ui/b.tsx", ["function B() {"])].join("\n");
  assert.deepEqual(structuralSignals(two).map((signal) => signal.path), [PART, "apps/web/src/shared/ui/b.tsx"]);
});

test("값·인자·들여쓰기만 바꾼 줄과 클래스를 합치는 cn import는 구조 신호가 아니다", () => {
  for (const [name, added, removed] of [
    ["상수 값", ["export const HELP_PAGE_PUBLISHED = true;"], ["export const HELP_PAGE_PUBLISHED = false;"]],
    ["훅 인자", ["  const [open, setOpen] = useState(true);"], ["  const [open, setOpen] = useState(false);"]],
    ["useMemo 안쪽 값", ["  const value = useMemo(() => rows.length + 1, [rows]);"], ["  const value = useMemo(() => rows.length, [rows]);"]],
    ["들여쓰기", ["    readonly school: string;"], ["  readonly school: string;"]],
    ["cn import", ["import { cn } from '@/shared/lib/cn';", "className={cn('flex', gap)}"], []],
  ]) {
    assert.deepEqual(structuralSignals(fileDiff(PART, added, { removed })), [], name);
  }
});

test("같은 훅을 하나 더 부르거나 props·함수 선언 줄을 고치거나 여러 줄 import에 이름을 더하면 구조 신호다", () => {
  for (const [name, added, removed] of [
    ["훅 하나 더", ["const a = useState(1);", "const b = useState(2);"], ["const a = useState(0);"]],
    ["props 자료형", ["  readonly onPick: (id: string) => void;"], ["  readonly onPick: () => void;"]],
    ["한 줄 props", ["function Row({ row, dense }: { row: Row; dense: boolean }) {"], ["function Row({ row }: { row: Row }) {"]],
    ["여러 줄 import", ["  CardFooter,"], []],
    ["client 경계", ["'use client';"], []],
    ["늦게 불러오기", ["  () => import('./rate-chart'),"], []],
    ["여러 줄 import의 출처", ["} from '../../_awards/utils/rows';"], ["} from './rows';"]],
    ["memo 부품", ["const Row = memo(function Row({ row }: Props) {"], []],
    ["forwardRef 부품", ["export const Field = forwardRef<HTMLInputElement, Props>((props, ref) => {"], []],
  ]) {
    assert.equal(structuralSignals(fileDiff(PART, added, { removed })).length, 1, name);
  }
});

test("이 게이트 병합 전에 연 PR은 새 절을 보지 않고, 그 뒤에 연 PR과 게이트 PR 자신은 본다", () => {
  const gateMergedAt = "2026-12-23T12:00:00Z";
  const opened = (pullRequestNumber, createdAt) =>
    appliesByOpenedTime({ pullRequestNumber, createdAt, gateMergedAt, gatePullRequest: STRUCTURE_GATE_PULL_REQUEST });

  assert.equal(opened(1158, "2026-12-19T11:17:05Z"), false);
  assert.equal(opened(STRUCTURE_GATE_PULL_REQUEST + 1, "2026-12-23T12:00:01Z"), true);
  assert.equal(opened(STRUCTURE_GATE_PULL_REQUEST, "2026-12-23T09:00:00Z"), true);
});

test("판정 글은 바뀐 부품과 모자란 칸, 한 줄로 끝내는 법을 함께 말한다", () => {
  const text = describeStructureVerdict(judgeStructureReview({ changedPaths: CHANGED, body: "" }));

  assert.match(text, /mine-table\.tsx/u);
  assert.match(text, /PULL_REQUEST_TEMPLATE/u);
  assert.match(text, /구조 변경: 없음/u);
});
