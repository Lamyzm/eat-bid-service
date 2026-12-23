import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { ghFailure, moveIssueOnBoard, runBoardSync, syncClosedCards } from "./board.mjs";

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

/** 카드의 실제 상태를 기억하는 가짜 보드다. 조회 필터 대신 상태로 고르고, 옮기면 기억한 상태를 바꾼다. */
function fakeBoard(cards, { pageSize = 100, stale = [] } = {}) {
  const requests = [];
  const call = async (query, variables) => {
    if (/^mutation/u.test(query)) {
      const items = Object.entries(variables).filter(([name]) => name.startsWith("item"));
      requests.push(items.length);
      assert.equal(query.match(/updateProjectV2ItemFieldValue/gu).length, items.length);
      for (const [name, id] of items) {
        assert.ok(query.includes("itemId:$" + name + ","), name);
        cards.find((card) => card.id === id).status = variables.option;
      }
      return {};
    }
    assert.equal(variables.closed, 'is:closed,merged -status:"끝"');
    assert.equal(variables.reopened, 'is:open status:"끝"');
    const node = ({ id, number, state, status }) => ({ id, fieldValueByName: status === null ? null : { name: status === "끝번호" ? "끝" : "할 일" }, content: { number, state } });
    const left = cards.filter((card) => (["CLOSED", "MERGED"].includes(card.state) && card.status !== "끝번호") || stale.includes(card.number));
    const from = Number(variables.after ?? 0);
    return { user: { projectV2: {
      id: "보드", field: { id: "상태칸", options: [{ id: "할일번호", name: "할 일" }, { id: "끝번호", name: "끝" }] },
      closed: { nodes: left.slice(from, from + pageSize).map(node), pageInfo: { hasNextPage: from + pageSize < left.length, endCursor: String(from + pageSize) } },
      reopened: { nodes: cards.filter((card) => card.state === "OPEN" && card.status === "끝번호").map(node) },
    } } };
  };
  return { call, requests };
}
const card = (number, state, status = "할일번호") => ({ id: `카드${number}`, number, state, status });

test("gh가 실패하면 부른 명령이 아니라 gh가 말한 이유를 보여 준다", () => {
  const failure = (fields) => ghFailure(Object.assign(new Error("Command failed: gh api graphql -F repositoryOwner={owner} -f query=query("), fields)).message;
  assert.equal(failure({ stderr: "gh: Your token has not been granted the required scopes\n자세한 줄\n" }), "gh: Your token has not been granted the required scopes");
  assert.match(failure({ stderr: "", killed: true }), /시간 안에 답하지/u);
  assert.equal(ghFailure(new Error("spawn gh ENOENT")).message, "spawn gh ENOENT");
});

describe("닫힌 일의 카드 맞추기", () => {
  test("닫힌 issue와 병합된 PR만 끝으로 옮기고, 다시 열린 일은 옮기지 않고 번호만 말한다", async () => {
    const cards = [card(1, "CLOSED"), card(2, "MERGED"), card(3, "OPEN"), card(4, "OPEN", "끝번호"), card(5, "CLOSED", "끝번호")];
    const { call } = fakeBoard(cards);
    assert.deepEqual(await syncClosedCards({ call }), { moved: [1, 2], reopened: [4] });
    assert.deepEqual(cards.map(({ status }) => status), ["끝번호", "끝번호", "할일번호", "끝번호", "끝번호"]);
  });

  test("여러 세션이 함께 부르거나 다시 불러도 결과가 같다", async () => {
    const cards = [card(1, "CLOSED"), card(2, "CLOSED")];
    const { call, requests } = fakeBoard(cards);
    await Promise.all([syncClosedCards({ call }), syncClosedCards({ call })]);
    assert.deepEqual(cards.map(({ status }) => status), ["끝번호", "끝번호"]);
    requests.length = 0;
    assert.deepEqual(await syncClosedCards({ call }), { moved: [], reopened: [] });
    assert.deepEqual(requests, [], "옮길 것이 없으면 보드에 쓰지 않는다");
  });

  test("색인이 늦어 열린 일이나 이미 옮긴 카드가 걸려 오면 옮겼다고 하지 않는다", async () => {
    const cards = [card(1, "CLOSED"), card(2, "OPEN"), card(3, "CLOSED", "끝번호"), card(4, "CLOSED", null)];
    const { call } = fakeBoard(cards, { stale: [2, 3] });
    assert.deepEqual((await syncClosedCards({ call })).moved, [1, 4]);
    assert.equal(cards[1].status, "할일번호");
  });

  test("카드가 많으면 끝까지 읽고 스무 장씩 나누어 옮긴다", async () => {
    const cards = Array.from({ length: 45 }, (_, index) => card(index + 1, "CLOSED"));
    const { call, requests } = fakeBoard(cards, { pageSize: 30 });
    assert.equal((await syncClosedCards({ call })).moved.length, 45);
    assert.deepEqual(requests, [20, 20, 5]);
    assert.ok(cards.every(({ status }) => status === "끝번호"));
  });

  test("명령은 옮긴 번호를 말하고, --dry-run은 옮기지 않으며, 모르는 인자는 거절한다", async () => {
    const { call, requests } = fakeBoard([card(1, "CLOSED"), card(4, "OPEN", "끝번호")]);
    const run = async (...args) => {
      const lines = [];
      await runBoardSync({ args, call, say: (line) => lines.push(line) });
      return lines;
    };
    assert.deepEqual(await run("--", "--dry-run"), ["닫힌 일의 카드 1개를 `끝`으로 옮길 예정입니다: #1", "다시 열린 일의 카드 1개가 `끝`에 있습니다. 옮기지 않았습니다: #4"]);
    assert.deepEqual(requests, []);
    assert.equal((await run())[0], "닫힌 일의 카드 1개를 `끝`으로 옮겼습니다: #1");
    assert.equal((await run())[0], "닫힌 일의 카드가 모두 `끝`에 있습니다.");
    await assert.rejects(run("--dryrun"), /쓰는 법/u);
  });

  test("보드나 끝 상태를 찾지 못하면 이유를 말하고 멈춘다", async () => {
    await assert.rejects(syncClosedCards({ call: async () => ({ user: { projectV2: null } }) }), /보드 .*찾지 못/u);
    const empty = { nodes: [], pageInfo: { hasNextPage: false } };
    const project = { id: "보드", field: null, closed: empty, reopened: empty };
    await assert.rejects(syncClosedCards({ call: async () => ({ user: { projectV2: project } }) }), /'끝'를 찾지 못/u);
  });
});
