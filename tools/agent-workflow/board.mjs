/** @module 책임: GitHub Projects 보드 "eatbid 일"에 issue를 올리고 상태·맡은 곳 칸을 맞추는 절차(일 시작·PR 열기·한꺼번에 맞추기)를 소유한다. */
import { spawnSync } from "node:child_process";

/**
 * 보드와 칸의 id다. 사용자 소유 보드라 CI의 기본 토큰으로는 읽지 못해, 이 절차는 사람·세션의 `gh` 로그인으로만 돈다
 * (ADR 0120). 칸 이름을 바꾸면 id는 그대로지만 옵션을 지우고 다시 만들면 id가 바뀌므로 여기도 고쳐야 한다.
 */
export const BOARD = {
  owner: "Lamyzm",
  number: 1,
  projectId: "PVT_kwHOA3jw0M4BsF5B",
  repository: "Lamyzm/eat-bid-service",
  statusField: "PVTSSF_lAHOA3jw0M4BsF5BzhqVlOk",
  status: { todo: "76a09fa5", doing: "fb40528b", review: "745cf7dd", done: "44ac92f8" },
  ownerField: "PVTSSF_lAHOA3jw0M4BsF5BzhqVlUo",
  owners: {
    "기획 세션": "891c4630",
    "실행 A(문서)": "6a9c1361",
    "실행 B(web 토대)": "73452615",
    "실행 C(값 검증)": "9dcfc5e2",
    "실행(화면)": "f61a09b0",
    사장님: "98b34c0b",
    대기: "c91f9520",
  },
};

const STATUS_NAMES = { "할 일": "todo", "진행 중": "doing", 리뷰: "review", 끝: "done" };

/**
 * 보드 항목과 열린 issue를 받아 무엇을 바꿀지 계산한다. 실행과 판정을 가르는 이유는 pull-request.mjs와 같다.
 *
 * - 열린 issue가 보드에 없으면 올리고 "할 일"로 둔다.
 * - 닫힌 issue는 "끝"이다. 내장 "Item closed" 자동화가 켜지기 전에 닫힌 항목이 리뷰·빈칸에 남아 있었다.
 * - 열린 issue의 빈 상태는 "할 일"이다. 이미 사람이 고른 상태(진행 중·리뷰)는 건드리지 않는다.
 */
export function planBoardSync({ items, openIssues }) {
  const onBoard = new Set(items.filter((item) => item.number).map((item) => item.number));
  const actions = [];
  for (const issue of openIssues) {
    if (!onBoard.has(issue.number)) actions.push({ kind: "add", number: issue.number, status: "todo" });
  }
  for (const item of items) {
    if (!item.number) continue;
    const current = STATUS_NAMES[item.status] ?? null;
    if (item.state === "CLOSED") {
      if (current !== "done") actions.push({ kind: "status", itemId: item.id, number: item.number, status: "done" });
    } else if (current === null) {
      actions.push({ kind: "status", itemId: item.id, number: item.number, status: "todo" });
    }
  }
  return actions;
}

function gh(args, { input } = {}) {
  // 인자 배열로만 실행한다. 제목에 사용자 문자열이 들어가 명령 문자열로 합치면 Windows 인용 규칙에서 주입 경로가 된다.
  const result = spawnSync("gh", args, { encoding: "utf8", shell: false, windowsHide: true, input });
  if (result.error?.code === "ENOENT") throw new Error("gh를 찾을 수 없습니다. GitHub CLI가 설치돼 있어야 합니다.");
  if (result.status !== 0) throw new Error(`gh ${args.slice(0, 3).join(" ")} 실패: ${String(result.stderr).trim()}`);
  return String(result.stdout).trim();
}

function setSingleSelect(itemId, fieldId, optionId) {
  gh([
    "project",
    "item-edit",
    "--project-id",
    BOARD.projectId,
    "--id",
    itemId,
    "--field-id",
    fieldId,
    "--single-select-option-id",
    optionId,
  ]);
}

/**
 * issue를 보드에 올리고(이미 있으면 그 항목을 받는다) 상태와 맡은 곳을 채운다. `item-add`는 같은 issue에 같은 항목을
 * 돌려주므로 여러 번 불러도 항목이 늘지 않는다.
 */
export function ensureOnBoard({ number, status, owner }) {
  const url = `https://github.com/${BOARD.repository}/issues/${number}`;
  const itemId = gh(["project", "item-add", String(BOARD.number), "--owner", BOARD.owner, "--url", url, "--format", "json", "--jq", ".id"]);
  if (status) setSingleSelect(itemId, BOARD.statusField, BOARD.status[status]);
  if (owner) {
    const optionId = BOARD.owners[owner];
    if (!optionId) throw new Error(`맡은 곳 "${owner}"은 보드에 없습니다: ${Object.keys(BOARD.owners).join(", ")}`);
    setSingleSelect(itemId, BOARD.ownerField, optionId);
  }
  return itemId;
}

function readBoard() {
  const raw = gh(["project", "item-list", String(BOARD.number), "--owner", BOARD.owner, "--limit", "2000", "--format", "json"]);
  return JSON.parse(raw)
    .items.filter((item) => item.content?.type === "Issue" && item.content?.repository === BOARD.repository)
    .map((item) => ({ id: item.id, number: item.content.number, status: item.status ?? null, state: null }));
}

function readIssues(state) {
  const raw = gh(["issue", "list", "-R", BOARD.repository, "--state", state, "--limit", "2000", "--json", "number"]);
  return JSON.parse(raw).map((issue) => issue.number);
}

/** `pnpm board:sync [--dry]`. 보드 밖 열린 issue를 올리고 닫힌 항목을 끝으로, 빈 상태를 할 일로 맞춘다. */
export function runBoardSync({ args = [] } = {}) {
  const dry = args.includes("--dry");
  const closed = new Set(readIssues("closed"));
  const openIssues = readIssues("open").map((number) => ({ number }));
  const items = readBoard().map((item) => ({ ...item, state: closed.has(item.number) ? "CLOSED" : "OPEN" }));
  const actions = planBoardSync({ items, openIssues });
  const counts = { add: 0, done: 0, todo: 0 };
  for (const action of actions) {
    if (action.kind === "add") counts.add += 1;
    else counts[action.status] += 1;
    if (dry) continue;
    if (action.kind === "add") ensureOnBoard({ number: action.number, status: action.status });
    else setSingleSelect(action.itemId, BOARD.statusField, BOARD.status[action.status]);
  }
  process.stdout.write(
    `${dry ? "(읽기만) " : ""}보드에 올림 ${counts.add} · 끝으로 ${counts.done} · 할 일로 ${counts.todo}\n`,
  );
}
