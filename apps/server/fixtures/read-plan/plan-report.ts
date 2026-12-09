/**
 * @module 책임: 주어진 DB(로컬 운영 복원본 등)에 계획 검사를 돌려 문장별 판정을 출력하는 손 도구다. CI 검사가 합성 DB에서 낸
 * 판정이 실제 자료의 판정과 같은지 대조할 때 쓴다(#375). 운영 DB에는 돌리지 않는다.
 *
 * 쓰는 법: `bun fixtures/read-plan/plan-report.ts <postgres URL>` (apps/server에서)
 */
import postgres from "postgres";

import { createPlanCapture, productionPlannerSettings } from "./plan-capture";
import { describeReport, runPlanCheck } from "./plan-check";
import { findingKey, type PlanNode } from "./plan-findings";
import { planScenarios } from "./plan-scenarios";
import { planThresholds } from "./plan-thresholds";

function printTree(node: PlanNode, depth: number): void {
  const where = node["Relation Name"] === undefined ? "" : ` ${node["Relation Name"]}`;
  const index = node["Index Name"] === undefined ? "" : ` [${node["Index Name"]}${node["Index Cond"] === undefined ? " 조건없음" : ""}]`;
  console.log(`${"  ".repeat(depth)}${node["Node Type"]}${where}${index} rows=${Math.round(node["Plan Rows"])}`);
  for (const child of node.Plans ?? []) printTree(child, depth + 1);
}

const url = process.argv[2];
if (url === undefined) throw new Error("postgres URL을 인자로 준다");
const capture = createPlanCapture(url, productionPlannerSettings());
const sampler = postgres(url, { max: 1, onnotice: () => undefined });
try {
  const report = await runPlanCheck({ capture, sampler, scenarios: planScenarios.filter((scenario) => new RegExp(process.env.PLAN_ONLY ?? "").test(scenario.reader)), thresholds: planThresholds });
  for (const statement of report.statements) {
    const keys = statement.findings.map((finding) => findingKey(finding)).join(", ") || "-";
    console.log(`${statement.scenario}\t${keys}\t${statement.head.slice(0, 90)}`);
    if (process.env.PLAN_VERBOSE === "1") printTree(statement.plan, 1);
  }
  console.log(describeReport(report));
} finally {
  await Promise.all([capture.close(), sampler.end()]);
}
