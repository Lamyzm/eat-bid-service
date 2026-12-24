import { describe, expect, test } from "bun:test";

import type { PlanNode } from "../../fixtures/read-plan/plan-findings";
import { estimatedRowsRead } from "../../fixtures/read-plan/plan-rows";

type Node = PlanNode & { readonly "Parent Relationship"?: string };

const node = (type: string, rows: number, extra: Partial<Node> = {}): Node => ({ "Node Type": type, "Plan Rows": rows, "Plan Width": 8, ...extra });
const scan = (type: string, relation: string, rows: number, relationship?: string): Node =>
  node(type, rows, { Schema: "core", "Relation Name": relation, ...(relationship ? { "Parent Relationship": relationship } : {}) });

const sizes = new Map([["core.big", 2_000_000], ["core.small", 100]]);

describe("계획 하나가 읽는 행의 planner 셈(ADR 0125)", () => {
  test("순차 훑기는 걸러진 결과가 아니라 표 전체 행을 읽는다고 센다", () => {
    expect(estimatedRowsRead(scan("Seq Scan", "big", 10), sizes)).toBe(2_000_000);
  });

  test("Nested Loop 안쪽 색인 훑기는 바깥 행 수만큼 되풀이해 센다", () => {
    const plan = node("Nested Loop", 50, {
      Plans: [scan("Index Scan", "small", 50, "Outer"), scan("Index Scan", "big", 3, "Inner")],
    });
    expect(estimatedRowsRead(plan, sizes)).toBe(50 + 50 * 3);
  });

  test("Limit 아래 흘려보내는 훑기는 Limit 비율만큼만 세고, 정렬을 만나면 끝까지 센다", () => {
    const streaming = node("Limit", 1, { Plans: [scan("Index Scan", "big", 1_000, "Outer")] });
    expect(estimatedRowsRead(streaming, sizes)).toBe(1);
    const sorted = node("Limit", 1, { Plans: [node("Sort", 1_000, { "Parent Relationship": "Outer", Plans: [scan("Index Scan", "big", 1_000, "Outer")] })] });
    expect(estimatedRowsRead(sorted, sizes)).toBe(1_000);
  });

  test("Materialize 아래는 바깥이 몇 번 되풀이해도 한 번만 센다", () => {
    const plan = node("Nested Loop", 100, {
      Plans: [
        scan("Index Scan", "small", 100, "Outer"),
        node("Materialize", 5, { "Parent Relationship": "Inner", Plans: [scan("Index Scan", "big", 5, "Outer")] }),
      ],
    });
    expect(estimatedRowsRead(plan, sizes)).toBe(100 + 5);
  });

  test("hashed SubPlan은 부모 행 수와 무관하게 한 번만 센다", () => {
    const subplan = (name: string): Node => ({ ...scan("Index Scan", "big", 1_000, "SubPlan"), "Subplan Name": name } as Node);
    const hashed = node("Seq Scan", 50, { Schema: "core", "Relation Name": "small", Filter: "(hashed SubPlan 1)", Plans: [subplan("SubPlan 1")] } as Partial<Node>);
    expect(estimatedRowsRead(hashed, sizes)).toBe(100 + 1_000);
    const correlated = node("Seq Scan", 50, { Schema: "core", "Relation Name": "small", Filter: "(SubPlan 1)", Plans: [subplan("SubPlan 1")] } as Partial<Node>);
    expect(estimatedRowsRead(correlated, sizes)).toBe(100 + 50 * 1_000);
  });

  test("상수 배열에 든 값만 지나는 관문 아래는 배열 길이만큼만 되풀이해 센다", () => {
    const gated = (filter: string): Node =>
      node("Nested Loop", 1_000, {
        Plans: [
          scan("Index Scan", "small", 1_000, "Outer"),
          node("Result", 1, {
            "Parent Relationship": "Inner",
            "One-Time Filter": filter,
            Plans: [scan("Index Scan", "big", 12, "Outer"), { ...scan("Index Scan", "big", 7, "SubPlan"), "Subplan Name": "SubPlan 1" }],
          } as Partial<Node>),
        ],
      });
    expect(estimatedRowsRead(gated("(mine.auction_attempt_id = ANY ('{11,12,13}'::bigint[]))"), sizes)).toBe(1_000 + 3 * (12 + 7));
    expect(estimatedRowsRead(gated("(mine.auction_attempt_id <> ALL ('{11,12,13}'::bigint[]))"), sizes)).toBe(1_000 + 1_000 * (12 + 7));
  });

  test("Merge Join은 짧은 쪽이 끝나면 멈추므로 긴 쪽 전체를 세지 않는다", () => {
    const plan = node("Merge Join", 7, {
      Plans: [scan("Index Scan", "small", 7, "Outer"), scan("Index Scan", "big", 36_000, "Inner")],
    });
    expect(estimatedRowsRead(plan, sizes)).toBe(7 + 7);
  });
});
