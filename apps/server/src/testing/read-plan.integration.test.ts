import { afterAll, describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import postgres from "postgres";

import { disposableDatabase, type DisposableDatabase } from "../../fixtures/disposable-database.fixture";
import { createPlanCapture, productionPlannerSettings, type PlanCapture } from "../../fixtures/read-plan/plan-capture";
import { describeReport, relationRows, repositoryRoot, runPlanCheck, type PlanCheckReport } from "../../fixtures/read-plan/plan-check";
import { describeOperationReport, prepareOperationContext, runOperationCheck } from "../../fixtures/read-plan/operation-check";
import { Temporal } from "@eatbid/domain";
import { findingKey } from "../../fixtures/read-plan/plan-findings";
import { planScenarios } from "../../fixtures/read-plan/plan-scenarios";
import { applyStatistics, type ProductionStatistics } from "../../fixtures/read-plan/plan-statistics";
import { planThresholds } from "../../fixtures/read-plan/plan-thresholds";

const readPlanDirectory = resolve(import.meta.dir, "../../fixtures/read-plan");
const syntheticVolume = readFileSync(join(readPlanDirectory, "synthetic-volume.sql"), "utf8");
const productionStatistics = JSON.parse(readFileSync(join(readPlanDirectory, "production-statistics.json"), "utf8")) as ProductionStatistics;

const planDatabase = disposableDatabase({
  task: "read-plan-375",
  migrationApplyCount: 1,
  seed: async (owner) => {
    await owner.unsafe(syntheticVolume);
    await applyStatistics(owner, productionStatistics);
  },
});

/**
 * DB 하나를 두 시험이 함께 쓴다. 합성 자료 채우기가 이 검사 시간의 대부분이라 시험마다 다시 세우지 않는다. 처음 쓰는 시험이
 * 띄운다 — hook에는 시간 제한을 줄 수 없어(bun 타입) 30초 기본 제한에 채우기가 걸리므로, 시험의 시간 제한 안에서 세운다.
 */
let opened: Promise<DisposableDatabase> | undefined;
let release: () => void = () => undefined;
let finished: Promise<void> = Promise.resolve();

function databaseReady(): Promise<DisposableDatabase> {
  opened ??= new Promise<DisposableDatabase>((resolveReady, rejectReady) => {
    finished = planDatabase.withDatabase(async (database) => {
      resolveReady(database);
      return new Promise<void>((resolveDone) => {
        release = resolveDone;
      });
    }).catch(rejectReady);
  });
  return opened;
}

async function check(scenarios = planScenarios): Promise<PlanCheckReport> {
  const database = await databaseReady();
  const capture: PlanCapture = createPlanCapture(database.apiUrl, productionPlannerSettings());
  const sampler = postgres(database.apiUrl, { max: 1, onnotice: () => undefined });
  try {
    return await runPlanCheck({ capture, sampler, scenarios, thresholds: planThresholds });
  } finally {
    await Promise.all([capture.close(), sampler.end()]);
  }
}

afterAll(async () => {
  if (opened === undefined) return;
  release();
  await finished;
  await planDatabase.expectOwnedContainersCleanedUp();
});

describe("화면 읽기 계획 검사(ADR 0084 결정 4, #375)", () => {
  test("운영 규모 통계에서 모든 화면 reader가 waiver 밖 위반·낡은 waiver·도중 실패 없이 계획된다", async () => {
    const report = await check();
    console.log(describeReport(report));
    expect(report.statements.length).toBeGreaterThan(50);
    expect({ violations: report.violations.length, staleWaivers: report.staleWaivers.length, failures: report.failures.length }, describeReport(report))
      .toEqual({ violations: 0, staleWaivers: 0, failures: 0 });
  }, 300_000);

  // 색인을 지웠다 다시 만드는 음성 시험보다 앞에 둔다. 다시 만든 색인은 주입한 운영 통계가 아니라 합성 크기를 가져 계획이 달라진다.
  test("operation마다 요청당 SQL 수와 추정 읽는 행이 성능 기준 안이고 낡은 허용·빠진 대표 요청이 없다(ADR 0125)", async () => {
    const database = await databaseReady();
    const capture = createPlanCapture(database.apiUrl, productionPlannerSettings());
    const sampler = postgres(database.apiUrl, { max: 1, onnotice: () => undefined });
    const now = Temporal.Instant.from("2026-12-05T03:00:00Z");
    try {
      const context = await prepareOperationContext(database, now);
      // 번호표를 켠 서버도 같은 기준을 지켜야 한다. 끈 서버만 재면 스위치를 켜는 날에야 넘친 것을 안다(#1571).
      for (const valueSplit of ["off", "on"] as const) {
        const report = await runOperationCheck({ database, context, valueSplit, capture, relationRows: await relationRows(sampler), now });
        const described = `번호표 ${valueSplit}: ${describeOperationReport(report)}`;
        console.log(described);
        expect(report.measurements.length).toBeGreaterThan(80);
        expect({ violations: report.violations, staleExceedances: report.staleExceedances, failures: report.failures }, described)
          .toEqual({ violations: [], staleExceedances: [], failures: [] });
      }
    } finally {
      await Promise.all([capture.close(), sampler.end()]);
    }
  }, 300_000);

  test("새 reader 파일은 시나리오 없이 들어오지 못한다", () => {
    const modules = resolve(repositoryRoot, "apps/server/src/modules");
    const readers = readdirSync(modules, { recursive: true, encoding: "utf8" })
      .filter((path) => /infrastructure[\\/]drizzle[\\/]drizzle-[a-z-]+-reader\.ts$/.test(path))
      .map((path) => relative(repositoryRoot, join(modules, path)).replaceAll("\\", "/"))
      .filter((path) => /export class Drizzle\w+Reader\b/.test(readFileSync(resolve(repositoryRoot, path), "utf8")));
    const covered = new Set(planScenarios.map((scenario) => scenario.reader));
    expect(readers.filter((reader) => !covered.has(reader))).toEqual([]);
  });

  test("auction_revision_attempt_latest_idx를 지우면 공고 회차 조회가 막힌다(2026-12-08 장부 32초 재현)", async () => {
    const database = await databaseReady();
    await database.owner.unsafe("drop index core.auction_revision_attempt_latest_idx");
    try {
      const affected = planScenarios.filter((scenario) => /drizzle-auction-(reader|roster-reader)\.ts$/.test(scenario.reader));
      const report = await check(affected);
      const blocked = report.violations.map((violation) => `${violation.scenario}: ${findingKey(violation.finding)}`);
      expect(blocked.some((line) => line.includes("core.auction_revision")), describeReport(report)).toBe(true);
    } finally {
      await database.owner.unsafe(`create index auction_revision_attempt_latest_idx on core.auction_revision
        (auction_attempt_id, observation_id desc, auction_revision_id desc)`);
    }
  }, 300_000);

});
