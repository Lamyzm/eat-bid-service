import { describe, expect, test } from "bun:test";

import { findingKey, planFindings, type PlanCatalog, type PlanNode, type PlanThresholds } from "../../fixtures/read-plan/plan-findings";

const catalog: PlanCatalog = {
  parentOf: (qualified) => (qualified.startsWith("core.bid_submission_") ? "core.bid_submission" : qualified),
  leadingColumnOf: (index) =>
    ({ auction_revision_attempt_pair_key: "auction_revision_id", auction_revision_attempt_latest_idx: "auction_attempt_id" })[index] ?? null,
};

const thresholds: PlanThresholds = {
  relationRows: new Map([
    ["core.auction_revision", 400_000],
    ["core.bid_submission_2026", 3_000_000],
    ["core.bid_submission_2027", 0],
    ["app.workspace", 4],
  ]),
  largeRelationRows: 100_000,
  largeSortRows: 100_000,
  largeResultRows: 50_000,
};

function node(type: string, extra: Partial<PlanNode> = {}): PlanNode {
  return { "Node Type": type, "Plan Rows": 10, "Plan Width": 8, ...extra };
}

function keys(root: PlanNode): string[] {
  return planFindings(root, catalog, thresholds).map(findingKey);
}

describe("계획 판정(plan-findings)", () => {
  test("큰 분할 표의 Seq Scan은 부모 이름으로 잡는다", () => {
    const root = node("Seq Scan", { Schema: "core", "Relation Name": "bid_submission_2026" });
    expect(keys(root)).toEqual(["seq-scan core.bid_submission"]);
  });

  test("작은 표의 Seq Scan은 잡지 않는다", () => {
    expect(keys(node("Seq Scan", { Schema: "app", "Relation Name": "workspace" }))).toEqual([]);
  });

  test("큰 표의 빈 분할을 훑는 것은 잡지 않는다(크기는 물리 표로 잰다)", () => {
    expect(keys(node("Seq Scan", { Schema: "core", "Relation Name": "bid_submission_2027" }))).toEqual([]);
  });

  test("색인 둘째 열로만 찾으면 색인 통째 읽기로 잡는다(2026-12-08 장부 모양)", () => {
    const root = node("Index Scan", {
      Schema: "core",
      "Relation Name": "auction_revision",
      "Index Name": "auction_revision_attempt_pair_key",
      "Index Cond": "(r.auction_attempt_id = $1)",
    });
    expect(keys(root)).toEqual(["index-without-leading-column core.auction_revision"]);
  });

  test("색인 앞 열 조건이 있으면 별칭이 붙어도 통과한다", () => {
    const root = node("Index Scan", {
      Schema: "core",
      "Relation Name": "auction_revision",
      "Index Name": "auction_revision_attempt_latest_idx",
      "Index Cond": "((latest.auction_attempt_id = $1) AND (latest.observation_id > 3))",
    });
    expect(keys(root)).toEqual([]);
  });

  test("text_pattern_ops 범위 연산자로 앞 열을 좁히면 통과한다(공고번호 앞부분 찾기)", () => {
    const root = node("Index Scan", {
      Schema: "core",
      "Relation Name": "auction_revision",
      "Index Name": "auction_revision_display_bid_no_idx",
      "Index Cond": "((revision.display_bid_no ~>=~ $1) AND (revision.display_bid_no ~<~ $2))",
    });
    expect(keys(root)).toEqual([]);
  });

  test("Bitmap Index Scan은 위 Bitmap Heap Scan의 표로 판정한다", () => {
    const root = node("Bitmap Heap Scan", {
      Schema: "core",
      "Relation Name": "auction_revision",
      Plans: [node("Bitmap Index Scan", { "Index Name": "auction_revision_attempt_pair_key", "Index Cond": "(auction_attempt_id = 7)" })],
    });
    expect(keys(root)).toEqual(["index-without-leading-column core.auction_revision"]);
  });

  test("큰 정렬과 큰 결과는 표 없이 종류만 열쇠로 쓰고 한 번만 낸다", () => {
    const sort = node("Sort", { "Plan Rows": 200_000, Plans: [node("Seq Scan", { Schema: "app", "Relation Name": "workspace", "Plan Rows": 200_000 })] });
    const root = node("Append", { "Plan Rows": 60_000, Plans: [sort, sort] });
    expect(keys(root)).toEqual(["large-sort", "large-result"]);
  });
});
