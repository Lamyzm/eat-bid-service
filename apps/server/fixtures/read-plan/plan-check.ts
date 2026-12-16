/**
 * @module 책임: 시나리오를 돌려 가로챈 SQL마다 계획 판정 열쇠를 모으고, reader 파일의 `@plan-waiver`와 맞대 막을 위반과
 * 낡은 waiver를 가른다(#375, ADR 0084 결정 4).
 *
 * 면제는 별도 목록 파일이 아니라 질의를 가진 reader 파일 머리에 둔다(ADR 0042 — 파일 밖 목록은 낡아도 아무도 모른다).
 * 면제할 위반이 사라진 waiver는 실패다. 그래서 waiver는 늘 지금 위반과 같은 집합이다.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type postgres from "postgres";

import type { PlanCapture } from "./plan-capture";
import { findingKey, planFindings, type PlanFinding, type PlanNode, type PlanThresholds } from "./plan-findings";
import { readPlanSamples } from "./plan-samples";
import type { PlanScenario } from "./plan-scenarios";

export const repositoryRoot = resolve(import.meta.dir, "../../../..");

export interface StatementResult {
  readonly scenario: string;
  readonly reader: string;
  /** 문장 머리 한 줄. 보고용이다. */
  readonly head: string;
  readonly findings: readonly PlanFinding[];
  readonly plan: PlanNode;
}

export interface PlanWaiver {
  readonly reader: string;
  readonly key: string;
  readonly line: string;
}

export interface ScenarioFailure {
  readonly scenario: string;
  readonly reader: string;
  readonly message: string;
}

export interface PlanCheckReport {
  readonly statements: readonly StatementResult[];
  /** 도중에 실패한 시나리오. 그 뒤 질의를 못 쟀으므로 검사는 실패로 본다. */
  readonly failures: readonly ScenarioFailure[];
  /** waiver 없는 위반. 하나라도 있으면 검사가 실패한다. */
  readonly violations: readonly (StatementResult & { readonly finding: PlanFinding })[];
  /** 면제할 위반이 없는 waiver. 하나라도 있으면 검사가 실패한다. */
  readonly staleWaivers: readonly PlanWaiver[];
  /** 시나리오마다 실행과 EXPLAIN에 쓴 밀리초. CI 시간 예산을 어디서 쓰는지 본다. */
  readonly durations: readonly { readonly scenario: string; readonly milliseconds: number }[];
}

/**
 * `// @plan-waiver <열쇠> owner=#N reason="…" moveTrigger="…"` 한 줄이다. 열쇠는 `seq-scan core.bid_submission`처럼
 * 판정 종류와 표다. reason은 왜 지금은 훑어야 하는지, moveTrigger는 언제 mart로 옮기는지(측정 조건)다.
 */
const waiverPattern = /^\s*\/\/\s*@plan-waiver\s+(seq-scan|index-without-leading-column|large-sort|large-result)(?:\s+([a-z_]+\.[a-z_]+))?\s+owner=#\d+\s+reason="[^"]+"\s+moveTrigger="[^"]+"\s*$/;

export function readWaivers(reader: string, source = readFileSync(resolve(repositoryRoot, reader), "utf8")): readonly PlanWaiver[] {
  const waivers: PlanWaiver[] = [];
  for (const line of source.split(/\r?\n/)) {
    if (!line.includes("@plan-waiver")) continue;
    const match = waiverPattern.exec(line);
    if (match === null) throw new Error(`${reader}: @plan-waiver 형식이 틀렸다 — ${line.trim()}`);
    waivers.push({ reader, key: findingKey({ kind: match[1] as PlanFinding["kind"], relation: match[2] ?? null }), line: line.trim() });
  }
  return waivers;
}

/**
 * 표 크기는 planner가 보는 값(`pg_class.reltuples`)을 그대로 쓴다. 합성 DB에서는 운영 실측으로 맞춰 둔 값이고, 복원본에서는 실제
 * 값이다. 분할 표는 자식마다 따로 둔다 — 판정은 실제로 훑는 물리 표의 크기로 한다(plan-findings.ts).
 */
export async function relationRows(sql: ReturnType<typeof postgres>): Promise<ReadonlyMap<string, number>> {
  const rows = await sql<{ relation: string; tuples: number }[]>`
    select n.nspname || '.' || c.relname as relation, greatest(c.reltuples, 0)::float8 as tuples
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where c.relkind = 'r' and n.nspname in ('core', 'mart', 'app', 'ingest')`;
  return new Map(rows.map((row) => [row.relation, Number(row.tuples)]));
}

export async function runPlanCheck(input: {
  readonly capture: PlanCapture;
  readonly sampler: ReturnType<typeof postgres>;
  readonly scenarios: readonly PlanScenario[];
  readonly thresholds: Omit<PlanThresholds, "relationRows">;
}): Promise<PlanCheckReport> {
  const samples = await readPlanSamples(input.sampler);
  const catalog = await input.capture.catalog();
  const thresholds: PlanThresholds = { ...input.thresholds, relationRows: await relationRows(input.sampler) };
  const statements: StatementResult[] = [];
  const failures: ScenarioFailure[] = [];
  const durations: { scenario: string; milliseconds: number }[] = [];
  for (const scenario of input.scenarios) {
    const started = performance.now();
    input.capture.take();
    // reader가 자료 때문에 도중에 실패해도 그때까지 보낸 문장의 계획은 잰다. 실패는 따로 보고한다 — 실패 뒤의 질의는 못 쟀다는 뜻이다.
    try {
      await scenario.run({ database: input.capture.database, unitOfWork: input.capture.unitOfWork, samples });
    } catch (error) {
      failures.push({ scenario: scenario.name, reader: scenario.reader, message: error instanceof Error ? error.message : String(error) });
    }
    const captured = input.capture.take();
    if (captured.length === 0) throw new Error(`${scenario.name}: reader가 SELECT를 하나도 보내지 않았다 — 시나리오가 질의 경로를 못 탔다`);
    for (const statement of captured) {
      const plan = await input.capture.explain(statement);
      statements.push({
        scenario: scenario.name,
        reader: scenario.reader,
        head: statement.text.replace(/\s+/g, " ").trim().slice(0, 140),
        findings: planFindings(plan, catalog, thresholds),
        plan,
      });
    }
    durations.push({ scenario: scenario.name, milliseconds: Math.round(performance.now() - started) });
  }
  const readers = [...new Set(input.scenarios.map((scenario) => scenario.reader))];
  const waivers = readers.flatMap((reader) => readWaivers(reader));
  const waived = new Set(waivers.map((waiver) => `${waiver.reader}|${waiver.key}`));
  const violations = statements.flatMap((statement) => statement.findings
    .filter((finding) => !waived.has(`${statement.reader}|${findingKey(finding)}`))
    .map((finding) => ({ ...statement, finding })));
  const used = new Set(statements.flatMap((statement) => statement.findings.map((finding) => `${statement.reader}|${findingKey(finding)}`)));
  const staleWaivers = waivers.filter((waiver) => !used.has(`${waiver.reader}|${waiver.key}`));
  return { statements, failures, violations, staleWaivers, durations };
}

export function describeReport(report: PlanCheckReport): string {
  const lines = [`문장 ${report.statements.length}개를 쟀다.`];
  for (const violation of report.violations) {
    lines.push(`위반 [${violation.scenario}] ${violation.reader}: ${findingKey(violation.finding)} — ${violation.finding.detail}`);
    lines.push(`    ${violation.head}`);
  }
  for (const failure of report.failures) lines.push(`시나리오 실패 [${failure.scenario}] ${failure.reader}: ${failure.message}`);
  for (const waiver of report.staleWaivers) lines.push(`낡은 waiver ${waiver.reader}: ${waiver.line}`);
  const slowest = [...report.durations].sort((left, right) => right.milliseconds - left.milliseconds).slice(0, 5);
  lines.push(`오래 걸린 시나리오: ${slowest.map((entry) => `${entry.scenario} ${entry.milliseconds}ms`).join(", ")}`);
  return lines.join("\n");
}
