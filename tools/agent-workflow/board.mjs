/**
 * @module 책임: GitHub Projects 보드 `eatbid 일`의 자리와 상태 이름, issue를 올려 상태를 옮기는 절차와 닫힌 일의 카드를 `끝`으로
 * 맞추는 절차를 소유한다(ADR 0132).
 *
 * 보드는 사용자 소유라 CI의 기본 토큰으로는 읽지 못한다. 그래서 사람과 세션의 `gh` 로그인으로만 부르고, 실패해도 부른 일을
 * 멈추지 않는다. 일의 상태를 판정하는 원천은 issue와 PR이고(ADR 0073) 보드는 그것을 보여 주는 화면이다.
 */
import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const BOARD = {
  owner: "Lamyzm",
  number: 1,
  statusField: "Status",
  status: { todo: "할 일", doing: "진행 중", review: "리뷰", done: "끝" },
};

const run = promisify(execFile);

/** execFile 오류의 글은 부른 명령 전체라 이유가 보이지 않는다. gh가 stderr에 적은 첫 줄을 이유로 쓴다. */
export function ghFailure(error) {
  if (error.killed) return new Error("GitHub이 시간 안에 답하지 않았습니다", { cause: error });
  const [reason] = (String(error.stderr ?? "").trim() || error.message).split(/\r?\n/u);
  return new Error(reason, { cause: error });
}

/**
 * GraphQL을 `gh`로 부른다. 값은 명령 글에 끼우지 않고 변수로 넘긴다. `{owner}`·`{repo}`는 gh가 지금 저장소로 채운다.
 */
export async function graphql(query, variables = {}, { cwd, timeout = 20_000 } = {}) {
  const fields = Object.entries(variables).flatMap(([name, value]) => [typeof value === "number" ? "-F" : "-f", `${name}=${value}`]);
  const { stdout } = await run("gh", ["api", "graphql", "-F", "repositoryOwner={owner}", "-F", "repositoryName={repo}", ...fields, "-f", `query=${query}`], {
    cwd, timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
  }).catch((error) => { throw ghFailure(error); });
  return JSON.parse(stdout).data;
}

const FIND = `query($repositoryOwner:String!,$repositoryName:String!,$issue:Int!,$owner:String!,$board:Int!,$field:String!){
  repository(owner:$repositoryOwner,name:$repositoryName){issue(number:$issue){id}}
  user(login:$owner){projectV2(number:$board){id field(name:$field){... on ProjectV2SingleSelectField{id options{id name}}}}}
}`;
/** `-status:`는 상태가 빈 카드도 잡는다. 그래서 보드 전체를 읽지 않고 옮길 것만 받는다. */
const CARD_FIELDS = "content{... on Issue{number state} ... on PullRequest{number state}}";
const CLOSED = `query($owner:String!,$board:Int!,$field:String!,$closed:String!,$reopened:String!,$after:String){
  user(login:$owner){projectV2(number:$board){id field(name:$field){... on ProjectV2SingleSelectField{id options{id name}}}
    closed:items(first:100,after:$after,query:$closed){pageInfo{hasNextPage endCursor} nodes{id fieldValueByName(name:$field){... on ProjectV2ItemFieldSingleSelectValue{name}} ${CARD_FIELDS}}}
    reopened:items(first:100,query:$reopened){nodes{${CARD_FIELDS}}}
  }}
}`;
const ADD = `mutation($project:ID!,$content:ID!){addProjectV2ItemById(input:{projectId:$project,contentId:$content}){item{id}}}`;
const MOVE = `mutation($project:ID!,$item:ID!,$field:ID!,$option:String!){
  updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,value:{singleSelectOptionId:$option}}){projectV2Item{id}}
}`;

/** 칸과 상태의 id는 보드 설정을 고치면 바뀐다. 적어 두지 않고 읽어 온 보드에서 이름으로 찾는다. */
function statusTarget(project, status) {
  const option = project?.field?.options?.find(({ name }) => name === status);
  if (!option) throw new Error(`보드 ${BOARD.owner}/${BOARD.number}의 ${BOARD.statusField}에서 '${status}'를 찾지 못했습니다`);
  return { project: project.id, field: project.field.id, option: option.id };
}

/** issue를 보드에 올리고 상태를 옮긴다. 이미 있는 issue를 올리면 GitHub이 같은 항목을 돌려주므로 여러 번 불러도 된다. */
export async function moveIssueOnBoard({ issue, status, cwd, call = graphql }) {
  const found = await call(FIND, { issue, owner: BOARD.owner, board: BOARD.number, field: BOARD.statusField }, { cwd });
  const content = found.repository?.issue?.id;
  if (!content) throw new Error(`issue #${issue}을 찾지 못했습니다`);
  const target = statusTarget(found.user?.projectV2, status);
  const added = await call(ADD, { project: target.project, content }, { cwd });
  await call(MOVE, { ...target, item: added.addProjectV2ItemById.item.id }, { cwd });
}

/** 한 요청에 담는 카드 수다. 별칭을 붙인 mutation 하나로 옮겨 카드마다 요청을 보내지 않는다. */
const MOVE_BATCH = 20;

function moveManyQuery(count) {
  const indexes = Array.from({ length: count }, (_, index) => index);
  return `mutation($project:ID!,$field:ID!,$option:String!${indexes.map((index) => `,$item${index}:ID!`).join("")}){
    ${indexes.map((index) => `move${index}:updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item${index},fieldId:$field,value:{singleSelectOptionId:$option}}){clientMutationId}`).join("\n    ")}
  }`;
}

/**
 * 닫힌 issue와 PR의 카드를 `끝`으로 옮긴다. 보드의 기본 자동 이동은 API로 켤 수 없어 이 절차가 대신한다. 완료와 계획 취소를
 * 구분하지 않는다. 다시 열린 일이 `끝`에 있으면 어디로 돌릴지 알 수 없으므로 옮기지 않고 번호만 돌려준다.
 *
 * 같은 카드를 같은 상태로 옮기는 일이라 여러 세션이 함께 불러도 결과가 같다. 필터가 쓰는 색인은 늦게 바뀔 수 있어, 옮기기 전에
 * 카드의 상태와 카드가 가리키는 일의 상태를 다시 본다.
 */
export async function syncClosedCards({ cwd, timeout, dryRun = false, call = graphql }) {
  const { done } = BOARD.status;
  const variables = { owner: BOARD.owner, board: BOARD.number, field: BOARD.statusField, closed: `is:closed,merged -status:"${done}"`, reopened: `is:open status:"${done}"` };
  const cards = [];
  let project;
  for (let after = ""; after !== null; ) {
    project = (await call(CLOSED, { ...variables, ...(after ? { after } : {}) }, { cwd, timeout })).user?.projectV2;
    if (!project) throw new Error(`보드 ${BOARD.owner}/${BOARD.number}을 찾지 못했습니다`);
    cards.push(...project.closed.nodes.filter(({ content, fieldValueByName }) => ["CLOSED", "MERGED"].includes(content?.state) && fieldValueByName?.name !== done));
    after = project.closed.pageInfo.hasNextPage ? project.closed.pageInfo.endCursor : null;
  }
  const target = statusTarget(project, done);
  for (let start = 0; !dryRun && start < cards.length; start += MOVE_BATCH) {
    const batch = cards.slice(start, start + MOVE_BATCH);
    await call(moveManyQuery(batch.length), { ...target, ...Object.fromEntries(batch.map(({ id }, index) => [`item${index}`, id])) }, { cwd, timeout });
  }
  return {
    moved: cards.map(({ content }) => content.number),
    reopened: project.reopened.nodes.filter(({ content }) => content?.state === "OPEN").map(({ content }) => content.number),
  };
}

/** `pnpm workflow:board-sync [--dry-run]`이다. */
export async function runBoardSync({ args = [], cwd = process.cwd(), call = graphql, say = (line) => process.stdout.write(`${line}\n`) } = {}) {
  const options = args.filter((argument) => argument !== "--");
  if (options.some((option) => option !== "--dry-run")) throw new Error("쓰는 법: pnpm workflow:board-sync [--dry-run]  (--dry-run은 옮길 카드만 보여 줍니다)");
  const dryRun = options.includes("--dry-run");
  const { moved, reopened } = await syncClosedCards({ cwd, dryRun, call });
  const numbers = (list) => list.map((number) => `#${number}`).join(", ");
  say(moved.length === 0 ? "닫힌 일의 카드가 모두 `끝`에 있습니다." : `닫힌 일의 카드 ${moved.length}개를 \`끝\`으로 ${dryRun ? "옮길 예정입니다" : "옮겼습니다"}: ${numbers(moved)}`);
  if (reopened.length > 0) say(`다시 열린 일의 카드 ${reopened.length}개가 \`끝\`에 있습니다. 옮기지 않았습니다: ${numbers(reopened)}`);
}
