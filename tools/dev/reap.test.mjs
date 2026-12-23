import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { TEST_DATABASE_LABEL, judgeDevContainers, judgeTestContainers, normalizePath } from "./reap.mjs";

const REPOSITORY = "f:/project/eat-bid-service/.git";
const LIVE = "f:/project/eat-bid-service/.claude/worktrees/850-value";
const GONE = "f:/project/eat-bid-service/.claude/worktrees/712-operator";

function judge(containers, { clients = () => 0 } = {}) {
  return judgeDevContainers(containers, {
    repository: REPOSITORY,
    worktrees: new Set(["f:/project/eat-bid-service", LIVE]),
    connectedClients: clients,
  }).map(({ container, action, reason }) => [container.name, action, reason]);
}

describe("개발 DB 회수", () => {
  test("Windows 경로는 git과 Node의 표기 차이와 대소문자를 같은 자리로 본다", () => {
    assert.equal(normalizePath("F:\\Project\\eat-bid-service\\", "win32"), normalizePath("F:/Project/eat-bid-service", "win32"));
    assert.equal(normalizePath("F:/Project/Eat", "win32"), normalizePath("f:/project/eat", "win32"));
  });

  test("worktree가 사라졌고 아무도 붙지 않은 컨테이너만 버린다", () => {
    const verdicts = judge([
      { name: "eatbid-dev", running: true, worktree: "f:/project/eat-bid-service", repository: REPOSITORY },
      { name: "eatbid-dev-850", running: true, worktree: LIVE, repository: REPOSITORY },
      { name: "eatbid-dev-712", running: true, worktree: GONE, repository: REPOSITORY },
    ]);
    assert.deepEqual(verdicts.map(([name, action]) => [name, action]), [
      ["eatbid-dev", "keep"],
      ["eatbid-dev-850", "keep"],
      ["eatbid-dev-712", "remove"],
    ]);
  });

  test("주인 label이 없는 옛 컨테이너는 이름에 번호가 있어도 지우지 않는다", () => {
    const [[, action, reason]] = judge([{ name: "eatbid-dev-712", running: true, worktree: undefined, repository: undefined }]);
    assert.equal(action, "keep");
    assert.match(reason, /label 없음/u);
  });

  test("다른 저장소의 컨테이너는 그 worktree가 이 저장소 목록에 없어도 남긴다", () => {
    const [[, action]] = judge([{ name: "eatbid-dev-9", running: false, worktree: GONE, repository: "c:/other/.git" }]);
    assert.equal(action, "keep");
  });

  test("worktree가 사라졌어도 다른 세션이 붙어 있거나 연결 수를 모르면 남긴다", () => {
    const container = { name: "eatbid-dev-712", running: true, worktree: GONE, repository: REPOSITORY };
    assert.equal(judge([container], { clients: () => 2 })[0][1], "keep");
    assert.equal(judge([container], { clients: () => undefined })[0][1], "keep");
  });

  test("멈춘 컨테이너는 연결을 묻지 않고 버린다", () => {
    const verdicts = judge(
      [{ name: "eatbid-dev-712", running: false, worktree: GONE, repository: REPOSITORY }],
      { clients: () => assert.fail("멈춘 컨테이너에 psql을 부르면 안 된다") },
    );
    assert.equal(verdicts[0][1], "remove");
  });
});

describe("시험 DB 회수", () => {
  const CREATED = 1_765_000_000_000;
  const verdict = (name, startedAt, exists = true) => judgeTestContainers([name], () => startedAt, { exists: () => exists })[0].action;

  test("이름에 든 주인 프로세스가 끝났거나 그 PID가 나중에 다시 쓰였으면 버린다", () => {
    assert.equal(verdict(`eatbid-db-foundation-4242-${CREATED}`, undefined, false), "remove");
    assert.equal(verdict(`eatbid-db-foundation-4242-${CREATED}`, CREATED - 60_000, false), "remove", "표를 읽은 뒤에 끝난 주인");
    assert.equal(verdict(`eatbid-db-foundation-4242-${CREATED}`, CREATED + 60_000), "remove");
  });

  test("주인이 살아 있거나 시작 시각을 모르거나 이름에 주인이 없으면 남긴다", () => {
    assert.equal(verdict(`eatbid-db-foundation-4242-${CREATED}`, CREATED - 60_000), "keep");
    assert.equal(verdict(`eatbid-db-foundation-4242-${CREATED}`, null), "keep");
    assert.equal(verdict("eatbid-dev-850", undefined), "keep");
  });

  test("프로세스 표를 읽은 뒤에 시작한 시험의 DB는 표에 주인이 없어도 남긴다", () => {
    assert.equal(verdict(`eatbid-db-foundation-4242-${CREATED}`, undefined, true), "keep");
    assert.equal(judgeTestContainers([`eatbid-db-foundation-${process.pid}-${Date.now()}`], () => undefined)[0].action, "keep");
  });

  test("옮겨 적은 이름 규칙과 label이 서버 시험의 원본과 같다", () => {
    const origin = readFileSync(new URL("../../apps/server/fixtures/test-container-reaper.fixture.ts", import.meta.url), "utf8");
    const copy = readFileSync(new URL("./reap.mjs", import.meta.url), "utf8");
    const pattern = (source, name) => new RegExp(`${name} = (.+);`, "u").exec(source)?.[1];
    assert.equal(pattern(copy, "TEST_DATABASE_NAME"), pattern(origin, "OWNED_NAME"));
    assert.equal(pattern(copy, "PID_REUSE_SLACK_MS"), pattern(origin, "PID_REUSE_SLACK_MS"));
    assert.equal(TEST_DATABASE_LABEL, `${JSON.parse(pattern(origin, "REAP_LABEL_KEY"))}=${JSON.parse(pattern(origin, "REAP_LABEL_VALUE"))}`);
  });
});
