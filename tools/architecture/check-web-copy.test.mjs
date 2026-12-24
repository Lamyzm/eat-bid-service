import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { inspectWebCopy } from "./web-copy/inspect.mjs";
import { COPY_BASELINE_PATH, COPY_RULES, countUnit, forbiddenWord, internalWord, isQuestion } from "./web-copy/policy.mjs";

const cli = fileURLToPath(new URL("./check-web-copy.mjs", import.meta.url));

function tree(files) {
  const root = mkdtempSync(path.join(tmpdir(), "eatbid-web-copy-"));
  for (const [relativePath, contents] of Object.entries(files)) {
    const target = path.join(root, relativePath);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, contents, "utf8");
  }
  return root;
}

test("금지 말 사전은 띄어쓰기가 달라도 낱말을 찾고 쓰는 말은 통과시킨다", () => {
  assert.equal(forbiddenWord("지난 1,184회차 중"), "회차");
  assert.equal(forbiddenWord("아침갱신 값"), "아침갱신");
  assert.equal(forbiddenWord("11월 값을 넣으세요."), undefined);
  assert.equal(forbiddenWord("하한 88% 공고"), undefined);
});

test("`하한 미달`은 띄어 쓴 꼴만 막고 쓰는 말 `하한미달`은 통과시킨다", () => {
  assert.equal(forbiddenWord("넣은 값이 하한 미달"), "하한 미달");
  assert.equal(forbiddenWord("하한미달 3건"), undefined);
  assert.equal(forbiddenWord("명암 모드 전환"), "명암");
  assert.equal(forbiddenWord("화면 밝기 바꾸기"), "화면 밝기");
  assert.equal(forbiddenWord("화면 모드"), undefined);
});

test("확장 사이드 패널 글도 같은 사전으로 보고 옛 위반 목록에 없으면 실패한다", () => {
  const root = tree({
    "apps/extension/src/panel/render.ts": "export const label = '맞춤 금액';\n",
    "apps/web/src/app/a.tsx": "export const A = () => <p>11월 값</p>;\n",
    [COPY_BASELINE_PATH]: JSON.stringify({ [COPY_RULES.FORBIDDEN_WORD]: [], [COPY_RULES.QUESTION]: [] }),
  });
  try {
    const failed = spawnSync(process.execPath, [cli], { env: { ...process.env, WEB_COPY_ROOT: root }, encoding: "utf8" });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /apps\/extension\/src\/panel\/render\.ts:1 \[copy-forbidden-word\] "맞춤"/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("상태 사전 패키지 글도 같은 사전으로 보고 질문형 문구를 막는다", () => {
  const root = tree({
    "packages/state-words/src/customer-states.ts": "export const title = '이용권을 연장할까요?';\n",
    "apps/web/src/app/a.tsx": "export const A = () => <p>11월 값</p>;\n",
    [COPY_BASELINE_PATH]: JSON.stringify({ [COPY_RULES.FORBIDDEN_WORD]: [], [COPY_RULES.QUESTION]: [] }),
  });
  try {
    const failed = spawnSync(process.execPath, [cli], { env: { ...process.env, WEB_COPY_ROOT: root }, encoding: "utf8" });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /packages\/state-words\/src\/customer-states\.ts:1 \[copy-question\]/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("한글 문장 뒤의 물음표만 질문형으로 보고 주소의 물음표는 보지 않는다", () => {
  assert.equal(isQuestion("이 사업장을 뺄까요?"), true);
  assert.equal(isQuestion("어느 구간에 모였나요 ?"), true);
  assert.equal(isQuestion("/work?month=11"), false);
  assert.equal(isQuestion("사업장을 뺐어요."), false);
});

test("화면 글만 보고 주석·import·시험 파일은 보지 않는다", () => {
  const root = tree({
    "apps/web/src/app/a.tsx": "// 회차는 우리 말이다\nexport const A = () => <p>지난 회차 결과</p>;\n",
    "apps/web/src/app/b.tsx": "export const B = () => <p title='값을 넣을까요?'>값</p>;\n",
    "apps/web/src/app/c.test.tsx": "export const C = () => <p>회차</p>;\n",
    "apps/web/src/app/d.tsx": "/* 사정률 */\nexport const D = () => <p>11월 값</p>;\n",
  });
  try {
    const report = inspectWebCopy({ repoRoot: root, sourceRoot: "apps/web/src" });
    assert.deepEqual(report.findings.map((item) => `${item.rule} ${item.path}`).sort(), [
      `${COPY_RULES.FORBIDDEN_WORD} apps/web/src/app/a.tsx`,
      `${COPY_RULES.QUESTION} apps/web/src/app/b.tsx`,
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("자주 묻는 질문의 펼침 머리·정의 목록 머리 안 물음은 사용자 질문이라 보지 않고 그 밖의 물음은 막는다", () => {
  const root = tree({
    "apps/web/src/app/faq.tsx": "export const F = () => <details><summary>AI가 무엇을 추천하나요?</summary><p>값 하나를 알려드려요.</p></details>;\n",
    "apps/web/src/app/check.tsx": "export const C = () => <dl><dt><b>자동으로 입찰하나요?</b></dt><dd>아니요.</dd></dl>;\n",
    "apps/web/src/app/ask.tsx": "export const A = () => <details><summary>질문</summary><p>값을 넣을까요?</p></details>;\n",
    "apps/web/src/app/word.tsx": "export const W = () => <summary>지난 회차는 어땠나요?</summary>;\n",
  });
  try {
    const report = inspectWebCopy({ repoRoot: root, sourceRoot: "apps/web/src" });
    assert.deepEqual(report.findings.map((item) => `${item.rule} ${item.path}`).sort(), [
      `${COPY_RULES.FORBIDDEN_WORD} apps/web/src/app/word.tsx`,
      `${COPY_RULES.QUESTION} apps/web/src/app/ask.tsx`,
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("넣을 공고 화면에서만 복사·넘겨주기·완료 표시 말을 막고 다른 화면은 보지 않는다", () => {
  const root = tree({
    "apps/web/src/app/(workspace)/work/_bid-values/components/a.tsx": "export const A = () => <button>넘겨주기</button>;\n",
    "apps/web/src/app/(workspace)/work/_bid-values/components/b.tsx": "export const B = () => <span aria-label='공고번호 복사'>E1</span>;\n",
    "apps/web/src/app/(workspace)/work/_bid-values/components/c.tsx": "export const C = () => <p>하한 90% 88.641%</p>;\n",
    "apps/web/src/app/(workspace)/auctions/d.tsx": "export const D = () => <button>복사</button>;\n",
  });
  try {
    const report = inspectWebCopy({ repoRoot: root, sourceRoot: "apps/web/src" });
    assert.deepEqual(report.findings.map((item) => `${item.rule} ${item.phrase} ${item.path}`).sort(), [
      `${COPY_RULES.SCREEN_WORD} 넘겨 apps/web/src/app/(workspace)/work/_bid-values/components/a.tsx`,
      `${COPY_RULES.SCREEN_WORD} 복사 apps/web/src/app/(workspace)/work/_bid-values/components/b.tsx`,
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("넣을 공고 화면에서 읽기 전용 표시인 넣음은 지나가고 복사·넘겨·완료·넣었어요와 안 넣음은 막는다", () => {
  const base = "apps/web/src/app/(workspace)/work/_notices/components";
  const root = tree({
    [`${base}/entered.tsx`]: "export const Entered = () => <span>넣음</span>;\n",
    [`${base}/copy.tsx`]: "export const Copy = () => <span>복사</span>;\n",
    [`${base}/hand.tsx`]: "export const Hand = () => <span>넘겨주기</span>;\n",
    [`${base}/done.tsx`]: "export const Done = () => <span>완료</span>;\n",
    [`${base}/said.tsx`]: "export const Said = () => <span>넣었어요</span>;\n",
    [`${base}/absent.tsx`]: "export const Absent = () => <span>안 넣음</span>;\n",
    [`${base}/denied.tsx`]: "export const Denied = () => <span>넣지 않음</span>;\n",
  });
  try {
    const report = inspectWebCopy({ repoRoot: root, sourceRoot: "apps/web/src" });
    assert.deepEqual(
      report.findings.map((item) => `${item.rule} ${item.phrase} ${item.path}`).sort(),
      [["완료", "done"], ["복사", "copy"], ["넘겨", "hand"], ["넣었어요", "said"], ["안 넣음", "absent"], ["넣지 않음", "denied"]]
        .map(([word, file]) => `${COPY_RULES.SCREEN_WORD} ${word} ${base}/${file}.tsx`)
        .sort(),
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("목록에 있는 옛 위반은 통과시키고, 새 위반과 사라진 열쇠는 실패로 보고하며 정리 명령은 지우기만 한다", () => {
  const root = tree({
    "apps/web/src/app/old.tsx": "export const A = () => <p>표본 120건</p>;\n",
    "apps/web/src/app/new.tsx": "export const B = () => <p>맞춤 금액</p>;\n",
    [COPY_BASELINE_PATH]: JSON.stringify({ [COPY_RULES.FORBIDDEN_WORD]: ["apps/web/src/app/old.tsx", "apps/web/src/app/gone.tsx"], [COPY_RULES.QUESTION]: [] }),
  });
  try {
    const run = () => spawnSync(process.execPath, [cli], { env: { ...process.env, WEB_COPY_ROOT: root }, encoding: "utf8" });
    const failed = run();
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /new\.tsx:1 \[copy-forbidden-word\] "맞춤"/u);
    assert.match(failed.stderr, /gone\.tsx'는 더 이상 위반이 아닙니다/u);
    assert.doesNotMatch(failed.stderr, /old\.tsx/u);

    rmSync(path.join(root, "apps/web/src/app/new.tsx"));
    const pruned = spawnSync(process.execPath, [cli, "--prune-baseline"], { env: { ...process.env, WEB_COPY_ROOT: root }, encoding: "utf8" });
    assert.equal(pruned.status, 0, pruned.stderr);
    const written = JSON.parse(readFileSync(path.join(root, COPY_BASELINE_PATH), "utf8"));
    assert.deepEqual(written[COPY_RULES.FORBIDDEN_WORD], ["apps/web/src/app/old.tsx"]);
    assert.equal(run().status, 0);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("내부어 `셈 밖`은 띄어쓰기와 상관없이, `못담`은 붙여 쓴 꼴만 막는다", () => {
  assert.equal(internalWord("셈 밖 3건은 하한 미달"), "셈 밖");
  assert.equal(internalWord("셈밖 공고"), "셈밖");
  assert.equal(internalWord("못담 2곳"), "못담");
  assert.equal(internalWord("값을 못 담았어요"), undefined);
  assert.equal(internalWord("셈할 공고"), undefined);
});

test("건수 단위 `줄`은 숫자·값 뒤에서만 막고 낱말 `줄`은 통과시킨다", () => {
  assert.equal(countUnit("줄", "text"), "줄");
  assert.equal(countUnit("사업장 12줄", "text"), "줄");
  assert.equal(countUnit("줄 중 3건", "after-value"), "줄");
  assert.equal(countUnit("한 줄로 줄여요", "text"), undefined);
  assert.equal(countUnit("줄이면 보여요", "after-value"), undefined);
  assert.equal(countUnit("줄 바꿈", "text"), undefined);
});

test("화면 소스의 `${n}줄`·`{n}줄`·단위 인자 `'줄'`을 찾고 새 위반이면 copy:lint가 실패한다", () => {
  const root = tree({
    "apps/web/src/app/a.tsx": "export const A = ({ n }: { n: number }) => <p>{n}줄</p>;\n",
    "apps/web/src/app/b.ts": "export const b = (n: number) => `${n}줄 중`;\n",
    "apps/web/src/app/c.ts": "export const c = (n: number) => formatCount(n, '줄');\n",
    "apps/web/src/app/d.tsx": "export const D = () => <p>한 줄로 줄여 보여요</p>;\n",
    "apps/web/src/app/e.tsx": "export const E = () => <p>셈 밖 3건</p>;\n",
    [COPY_BASELINE_PATH]: JSON.stringify({}),
  });
  try {
    const report = inspectWebCopy({ repoRoot: root, sourceRoot: "apps/web/src" });
    const byRule = (rule) => report.findings.filter((item) => item.rule === rule).map((item) => item.path).sort();
    assert.deepEqual(byRule(COPY_RULES.COUNT_UNIT), ["apps/web/src/app/a.tsx", "apps/web/src/app/b.ts", "apps/web/src/app/c.ts"]);
    assert.deepEqual(byRule(COPY_RULES.INTERNAL_WORD), ["apps/web/src/app/e.tsx"]);
    const failed = spawnSync(process.execPath, [cli], { env: { ...process.env, WEB_COPY_ROOT: root }, encoding: "utf8" });
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /\[copy-count-unit\]/u);
    assert.match(failed.stderr, /\[copy-internal-word\] "셈 밖"/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
