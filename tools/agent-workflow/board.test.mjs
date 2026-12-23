import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { moveIssueOnBoard } from "./board.mjs";

const PROJECT = { id: "보드", field: { id: "상태칸", options: [{ id: "가", name: "진행 중" }, { id: "나", name: "리뷰" }] } };

/** GitHub 대신 부른 차례와 변수를 적는다. */
function recorder(found) {
  const calls = [];
  const call = async (query, variables) => {
    calls.push([/mutation/u.test(query) ? (/addProjectV2ItemById/u.test(query) ? "올리기" : "옮기기") : "찾기", variables]);
    return /mutation/u.test(query) ? { addProjectV2ItemById: { item: { id: "카드" } } } : found;
  };
  return { calls, call };
}

describe("보드에서 issue 옮기기", () => {
  test("상태를 이름으로 찾아 카드를 올린 뒤 옮긴다", async () => {
    const { calls, call } = recorder({ repository: { issue: { id: "이슈" } }, user: { projectV2: PROJECT } });
    await moveIssueOnBoard({ issue: 1283, status: "리뷰", call });
    assert.deepEqual(calls.map(([step]) => step), ["찾기", "올리기", "옮기기"]);
    assert.equal(calls[0][1].issue, 1283);
    assert.deepEqual(calls[1][1], { project: "보드", content: "이슈" });
    assert.deepEqual(calls[2][1], { project: "보드", item: "카드", field: "상태칸", option: "나" });
  });

  test("issue나 상태를 찾지 못하면 보드를 바꾸지 않고 이유를 말한다", async () => {
    for (const [found, message] of [
      [{ repository: { issue: null }, user: { projectV2: PROJECT } }, /issue #7/u],
      [{ repository: { issue: { id: "이슈" } }, user: { projectV2: null } }, /'리뷰'를 찾지 못/u],
      [{ repository: { issue: { id: "이슈" } }, user: { projectV2: { id: "보드", field: { id: "상태칸", options: [] } } } }, /'리뷰'를 찾지 못/u],
    ]) {
      const { calls, call } = recorder(found);
      await assert.rejects(moveIssueOnBoard({ issue: 7, status: "리뷰", call }), message);
      assert.deepEqual(calls.map(([step]) => step), ["찾기"]);
    }
  });
});
