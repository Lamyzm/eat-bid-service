/**
 * @module 책임: `EXPLAIN (FORMAT JSON)` 계획 하나가 읽는 행을 planner 예상으로 셈한다(ADR 0125 결정 2). operation 성능 검사가 요청
 * 하나의 모든 문장에 대해 이 값을 더해 등급 상한과 맞댄다.
 *
 * 실제 행이 아니라 planner의 셈이다. 같은 통계·같은 설정이면 결정적이라 PR마다 흔들리지 않는 판정 열쇠가 된다. 셈 규칙을 바꾸면
 * 모든 operation의 숫자가 함께 바뀌므로 `exceeds` 값도 같은 변경에서 다시 맞춘다.
 */
import type { PlanNode } from "./plan-findings";

const sequentialScans = new Set(["Seq Scan", "Parallel Seq Scan", "Sample Scan"]);
// 표를 읽는 node다. Bitmap Index Scan은 위 Bitmap Heap Scan이 같은 행을 다시 세므로 넣지 않는다.
const indexedScans = new Set(["Index Scan", "Index Only Scan", "Bitmap Heap Scan", "Tid Scan", "Tid Range Scan"]);
// 아래를 끝까지 읽어야 첫 행을 내는 node다. 위의 Limit이 일찍 멈춰도 아래는 다 읽는다.
const blocking = new Set(["Sort", "Aggregate", "Hash", "Materialize", "SetOp", "WindowAgg", "Group"]);

type RowsNode = PlanNode & { readonly "Parent Relationship"?: string };

/**
 * - 순차 훑기는 표 전체 행(`reltuples`)을 읽는다고 본다. 조건으로 거른 결과(`Plan Rows`)는 읽은 양이 아니다.
 * - 색인·비트맵 훑기는 예상 결과 행이 곧 읽는 행이다.
 * - Nested Loop 안쪽과 SubPlan은 바깥 예상 행 수만큼 되풀이한다. InitPlan과 hashed SubPlan은 한 번이다.
 * - Materialize·Hash 아래는 한 번만 읽는다(담아 둔 것을 되풀이한다).
 * - Limit은 아래가 흘려보내는 동안 그 비율만큼만 읽게 한다. 정렬·집계처럼 끝까지 읽어야 하는 node를 만나면 비율은 1로 돌아간다.
 * - Merge Join은 한쪽이 끝나면 멈춘다. 한쪽 예상 행이 표 전체여도 다른 쪽·결과 행 중 큰 쪽까지만 읽는다고 본다(키가 고르게
 *   섞였다는 가정이며, 치우친 키에서는 덜 센다).
 * - Append는 갈래마다 필요한 행을 혼자 다 낼 수 있다고 본다. 어느 갈래가 행을 낼지 모르므로 예상 행 수로 나눠 갖게 하면 덜 센다.
 * - `바깥 공고 번호 = ANY(상수 배열)`만 보는 관문 아래는 배열에 든 공고에서만 실행된다. planner는 관문의 통과율을 1로 보므로, 되풀이를 배열 길이까지만 센다.
 *   바깥에 같은 공고가 거듭 나오면 덜 센다 — 투찰 줄에서 바로 찾는 조회는 같은 공고에 넣은 내 사업장 수만큼이다. `<> ALL` 관문은 거의 모두 통과하므로
 *   줄이지 않는다.
 */
/** 부모 식에 `hashed SubPlan N`으로 적힌 부분계획은 해시 집합을 한 번 만들고 행마다 그 집합을 본다. */
function isHashed(parent: RowsNode, child: PlanNode): boolean {
  const name = (child as RowsNode & { readonly "Subplan Name"?: string })["Subplan Name"];
  if (name === undefined) return false;
  const { Plans: _children, ...own } = parent;
  return new RegExp(`hashed ${name}\\b`).test(JSON.stringify(own));
}

/** build 뒤에 수집된 공고만 core에서 읽는 갈래의 관문을 통과할 수 있는 횟수다(`round-summary-relation.ts`의 `at`). 그런 관문이 아니면 제한이 없다. */
function gatedLoops(node: RowsNode): number {
  const filter = (node as RowsNode & { readonly "One-Time Filter"?: string })["One-Time Filter"];
  const members = filter === undefined ? undefined : /^\((?:\w+\.)?auction_attempt_id = ANY \('\{([\d,]*)\}'::bigint\[\]\)\)$/.exec(filter)?.[1];
  if (members === undefined) return Number.POSITIVE_INFINITY;
  return members === "" ? 0 : members.split(",").length;
}

function visit(node: RowsNode, loops: number, fraction: number, relationRows: ReadonlyMap<string, number>): number {
  const type = node["Node Type"];
  let own = 0;
  if (node["Relation Name"] !== undefined) {
    const relation = `${node.Schema ?? "public"}.${node["Relation Name"]}`;
    const repeat = type === "Parallel Seq Scan" ? 1 : loops;
    if (sequentialScans.has(type)) own = (relationRows.get(relation) ?? node["Plan Rows"]) * repeat * fraction;
    else if (indexedScans.has(type)) own = node["Plan Rows"] * repeat * fraction;
  }
  const children = node.Plans ?? [];
  const passing = Math.min(loops, gatedLoops(node));
  const outer = children.find((child) => (child as RowsNode)["Parent Relationship"] === "Outer");
  let total = own;
  for (const child of children) {
    const relationship = (child as RowsNode)["Parent Relationship"];
    let childLoops = passing;
    let childFraction = blocking.has(type) ? 1 : fraction;
    if (type === "Materialize" || type === "Hash") childLoops = 1;
    else if (type === "Nested Loop" && relationship === "Inner") childLoops = passing * Math.max(1, outer?.["Plan Rows"] ?? 1);
    else if (relationship === "SubPlan" && !isHashed(node, child)) childLoops = passing * Math.max(1, node["Plan Rows"]);
    if (relationship === "InitPlan") {
      childLoops = 1;
      childFraction = 1;
    }
    if (type === "Limit" && relationship === "Outer") childFraction = fraction * Math.min(1, node["Plan Rows"] / Math.max(1, child["Plan Rows"]));
    if (type === "Append" && relationship === "Member") childFraction = Math.min(1, (fraction * node["Plan Rows"]) / Math.max(1, child["Plan Rows"]));
    if (type === "Merge Join") {
      const other = children.find((sibling) => sibling !== child);
      const reach = Math.max(other?.["Plan Rows"] ?? 1, node["Plan Rows"], 1);
      childFraction = childFraction * Math.min(1, reach / Math.max(1, child["Plan Rows"]));
    }
    total += visit(child as RowsNode, childLoops, childFraction, relationRows);
  }
  return total;
}

export function estimatedRowsRead(plan: PlanNode, relationRows: ReadonlyMap<string, number>): number {
  return Math.round(visit(plan, 1, 1, relationRows));
}
