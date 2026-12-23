/**
 * @module 책임: GitHub Projects 보드 `eatbid 일`의 자리와 상태 이름, issue를 올려 상태를 옮기는 절차를 소유한다(ADR 0132).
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

/**
 * GraphQL을 `gh`로 부른다. 값은 명령 글에 끼우지 않고 변수로 넘긴다. `{owner}`·`{repo}`는 gh가 지금 저장소로 채운다.
 */
export async function graphql(query, variables = {}, { cwd, timeout = 20_000 } = {}) {
  const fields = Object.entries(variables).flatMap(([name, value]) => [typeof value === "number" ? "-F" : "-f", `${name}=${value}`]);
  const { stdout } = await run("gh", ["api", "graphql", "-F", "repositoryOwner={owner}", "-F", "repositoryName={repo}", ...fields, "-f", `query=${query}`], {
    cwd, timeout, windowsHide: true, maxBuffer: 16 * 1024 * 1024,
  });
  return JSON.parse(stdout).data;
}

const FIND = `query($repositoryOwner:String!,$repositoryName:String!,$issue:Int!,$owner:String!,$board:Int!,$field:String!){
  repository(owner:$repositoryOwner,name:$repositoryName){issue(number:$issue){id}}
  user(login:$owner){projectV2(number:$board){id field(name:$field){... on ProjectV2SingleSelectField{id options{id name}}}}}
}`;
const ADD = `mutation($project:ID!,$content:ID!){addProjectV2ItemById(input:{projectId:$project,contentId:$content}){item{id}}}`;
const MOVE = `mutation($project:ID!,$item:ID!,$field:ID!,$option:String!){
  updateProjectV2ItemFieldValue(input:{projectId:$project,itemId:$item,fieldId:$field,value:{singleSelectOptionId:$option}}){projectV2Item{id}}
}`;

/**
 * issue를 보드에 올리고 상태를 옮긴다. 이미 있는 issue를 올리면 GitHub이 같은 항목을 돌려주므로 여러 번 불러도 된다.
 * 칸과 상태의 id는 보드 설정을 고치면 바뀌어서, 적어 두지 않고 이름으로 그때그때 찾는다.
 */
export async function moveIssueOnBoard({ issue, status, cwd, call = graphql }) {
  const found = await call(FIND, { issue, owner: BOARD.owner, board: BOARD.number, field: BOARD.statusField }, { cwd });
  const content = found.repository?.issue?.id;
  const project = found.user?.projectV2;
  const option = project?.field?.options?.find(({ name }) => name === status);
  if (!content) throw new Error(`issue #${issue}을 찾지 못했습니다`);
  if (!option) throw new Error(`보드 ${BOARD.owner}/${BOARD.number}의 ${BOARD.statusField}에서 '${status}'를 찾지 못했습니다`);
  const added = await call(ADD, { project: project.id, content }, { cwd });
  const item = added.addProjectV2ItemById.item.id;
  await call(MOVE, { project: project.id, item, field: project.field.id, option: option.id }, { cwd });
}
