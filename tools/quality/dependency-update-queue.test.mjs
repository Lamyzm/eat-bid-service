import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** validate.yml의 workflow 단위 `concurrency` 값 하나를 읽는다. YAML 해석기를 저장소 뿌리에 들이지 않으려고 한 줄 값만 받는다. */
function concurrencyValue(key) {
  const block = /^concurrency:\n((?:[ #].*\n|\n)+)/mu.exec(read(".github/workflows/validate.yml").replaceAll("\r\n", "\n"));
  assert.ok(block, "validate.yml에 workflow 단위 concurrency가 없다");
  const line = new RegExp(`^  ${key}: (.+)$`, "mu").exec(block[1]);
  return line?.[1];
}

/**
 * GitHub 표현식을 실제 실행처럼 계산한다. 여기서 쓰는 `==`·`!=`·`&&`·`||`·`format`은 JavaScript와 뜻이 같고, 없는
 * 속성은 오류가 아니라 null이다(https://docs.github.com/en/actions/reference/workflows-and-actions/expressions).
 */
function evaluate(value, github) {
  if (value === undefined) return undefined;
  const lookUp = (path) => path.split(".").reduce((node, key) => node?.[key] ?? null, github);
  const format = (template, ...values) => template.replaceAll(/\{(\d+)\}/gu, (_, index) => values[Number(index)]);
  const whole = /^\$\{\{ (.+) \}\}$/u.exec(value);
  const calculate = (expression) =>
    new Function("lookUp", "format", `return ${expression.replaceAll(/'[^']*'|github\.([\w.]+)/gu, (token, path) => (path ? `lookUp("${path}")` : token))}`)(lookUp, format);
  if (whole && !whole[1].includes("${{")) return calculate(whole[1]);
  const text = value.replaceAll(/\$\{\{ (.+?) \}\}/gu, (_, expression) => calculate(expression));
  return text === "true" ? true : text === "false" ? false : text;
}

const run = (github) => {
  const context = { workflow: "변경 검증", ...github };
  return {
    group: evaluate(concurrencyValue("group"), context),
    cancelInProgress: evaluate(concurrencyValue("cancel-in-progress"), context),
    queue: evaluate(concurrencyValue("queue"), context) ?? "single",
  };
};

const pullRequest = (number, { openedBy, branch, ranBy = openedBy }) =>
  run({
    event_name: "pull_request",
    ref: `refs/pull/${number}/merge`,
    head_ref: branch,
    actor: ranBy,
    triggering_actor: ranBy,
    event: { pull_request: { number, user: { login: openedBy } } },
  });

const dependabot = (number, ranBy) => pullRequest(number, { openedBy: "dependabot[bot]", branch: `dependabot/npm_and_yarn/pkg-${number}`, ranBy });

test("자동 업데이트 PR의 검사는 PR이 여럿이어도 한 줄에 서서 하나씩 돌고, 기다리는 검사를 취소하지 않는다", () => {
  const first = dependabot(101);
  const second = dependabot(102);
  assert.equal(first.group, second.group);
  // 기본값(single)은 새 검사가 앞서 기다리던 다른 PR의 검사를 취소한다. 그러면 필수 검사가 비어 사람이 다시 돌려야 한다.
  assert.deepEqual([first.cancelInProgress, first.queue], [false, "max"]);
});

test("사람이 자동 업데이트 PR의 검사를 다시 돌리거나 커밋을 얹어도 같은 줄에 선다", () => {
  assert.deepEqual(dependabot(101, "octocat"), dependabot(102));
});

test("사람이 연 PR·main·수동 실행·merge queue는 가지마다 따로 돌고 새 실행이 옛 실행을 바로 대신한다", () => {
  const human = (number) => pullRequest(number, { openedBy: "octocat", branch: "feat/1-a" });
  const asBefore = (ref) => ({ group: `validate-변경 검증-${ref}`, cancelInProgress: true, queue: "single" });
  assert.deepEqual(human(7), asBefore("refs/pull/7/merge"));
  assert.deepEqual(human(8), asBefore("refs/pull/8/merge"));
  assert.deepEqual(run({ event_name: "push", ref: "refs/heads/main", event: {} }), asBefore("refs/heads/main"));
  assert.deepEqual(run({ event_name: "workflow_dispatch", ref: "refs/heads/main", event: { inputs: null } }), asBefore("refs/heads/main"));
  const queueRef = "refs/heads/gh-readonly-queue/main/pr-7-abc";
  assert.deepEqual(run({ event_name: "merge_group", ref: queueRef, event: { merge_group: {} } }), asBefore(queueRef));
});

test("사람이 연 PR은 가지 이름을 dependabot처럼 지어도, dependabot이 다시 돌려도 자동 업데이트 줄에 서지 않는다", () => {
  const lookalike = pullRequest(9, { openedBy: "octocat", branch: "dependabot/npm_and_yarn/pkg-9", ranBy: "dependabot[bot]" });
  assert.equal(lookalike.group, "validate-변경 검증-refs/pull/9/merge");
});

test("자동 업데이트 줄 이름은 배포·릴리스 workflow의 줄 이름과 겹치지 않는다 — 겹치면 배포가 그 뒤에 선다", () => {
  const { group } = dependabot(101);
  for (const file of ["build", "dev-image", "release-on-merge"]) {
    const other = /^concurrency:\n(?:[ #].*\n|\n)*?  group: (.+)$/mu.exec(read(`.github/workflows/${file}.yml`).replaceAll("\r\n", "\n"));
    assert.ok(other, `${file}.yml의 concurrency group을 찾지 못했다`);
    // 줄 이름은 대소문자를 가리지 않는다.
    assert.notEqual(other[1].toLowerCase(), group.toLowerCase(), file);
  }
});

test("dependabot은 어느 생태계에서도 열린 PR을 스스로 다시 맞추지 않는다 — main이 바뀔 때마다 검사가 전부 다시 돌지 않게", () => {
  const ecosystems = read(".github/dependabot.yml").split(/^  - package-ecosystem: /mu).slice(1);
  assert.ok(ecosystems.length > 0);
  for (const ecosystem of ecosystems) {
    const [name] = ecosystem.split(/\r?\n/u);
    assert.match(ecosystem, /^    rebase-strategy: "disabled"\r?$/mu, name);
  }
});

/** 생태계 하나의 `ignore` 목록에서 패키지 하나가 막는 버전 단계를 읽는다. 목록에 없으면 undefined다. */
function ignoredUpdates(ecosystem, dependency) {
  const block = read(".github/dependabot.yml").replaceAll("\r\n", "\n").split(/^  - package-ecosystem: /mu)
    .find((part) => part.startsWith(`"${ecosystem}"`));
  const rule = new RegExp(`^      - dependency-name: "${dependency}"\n        update-types: \\[(.+)\\]$`, "mu").exec(block ?? "");
  return rule?.[1].split(",").map((level) => level.trim().replaceAll('"', "").replace("version-update:semver-", ""));
}

test("다른 값과 함께 옮겨야 하는 버전은 자동 업데이트가 혼자 올리지 않는다", () => {
  // torch는 학습 결과를 재현하려고 정확한 버전으로 고정한다(ADR 0076). 고정한 동안은 patch도 올리지 않는다.
  assert.match(read("apps/dataplane/pyproject.toml"), /"torch==[\d.]+"/u);
  assert.deepEqual(ignoredUpdates("uv", "torch"), ["major", "minor", "patch"]);
  assert.deepEqual(ignoredUpdates("npm", "typescript"), ["major"]);
  assert.deepEqual(ignoredUpdates("npm", "@types/node"), ["major"]);
});
