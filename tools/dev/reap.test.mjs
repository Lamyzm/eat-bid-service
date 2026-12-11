import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { judgeDevContainers, normalizePath } from "./reap.mjs";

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
