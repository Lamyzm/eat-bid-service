// docker PostgreSQL이 필요한 통합 시험이다. 여기서만 확인되는 것은 runbook의 적재 스크립트가 실제 psql에서 발행을 통째로 넣거나 통째로 거절하는 일과,
// API 역할이 마지막 발행을 읽고 대시보드 역할은 줄을 읽지 못하는 일이다(ADR 0162). 업체와 수는 모두 지어낸 것이다.
import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { Effect } from "effect";
import { operatorFirmValueComparisonV1Operations } from "@eatbid/contracts";

import { connectTestSql, disposableDatabase, docker, expectDenied, repositoryRoot } from "../../../../../fixtures/disposable-database.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { DrizzleFirmValueComparisonReader } from "../../shared/firm-value-comparison/infrastructure/drizzle/drizzle-firm-value-comparison-reader";
import { ReadFirmValueComparison } from "../application/read-firm-value-comparison";
import { toFirmValueComparisonListResponse, toFirmValueComparisonResponse } from "../presentation/http/operator-firm-value-comparison.presenter";

const TASK = "firm-value-comparison";
const database = disposableDatabase({
  task: TASK,
  migrationApplyCount: 1,
  seed: async (owner) => {
    await owner.unsafe("insert into core.supplier_party (supplier_party_id, type) overriding system value values (501, 'company'), (502, 'company'), (503, 'company')");
  },
});

const scriptPath = resolve(repositoryRoot, "docs/operations/firm-value-comparison-load.sql");
const header = "supplier_party_id,month,compared,actual,replay,expected";

/** runbook의 둘째 절처럼 스크립트를 container에 두고 CSV는 psql의 표준 입력으로 흘린다. */
async function load(lines: readonly string[]): Promise<{ readonly exitCode: number; readonly output: string }> {
  const [name] = (await docker("ps", "--filter", `label=eatbid.task=${TASK}`, "--filter", `name=^eatbid-${TASK}-${process.pid}-`, "--format", "{{.Names}}")).split(/\r?\n/);
  await docker("cp", scriptPath, `${name}:/tmp/load.sql`);
  const child = Bun.spawn(
    ["docker", "exec", "-i", name!, "psql", "-U", "eatbid_owner", "-d", "eatbid_test",
      "-v", "from_month=2026-10", "-v", "through_month=2026-11", "-v", "model_version=model-example", "-v", "computed_at=2026-12-01T00:00:00+09:00",
      "-f", "/tmp/load.sql"],
    { stdin: new TextEncoder().encode(`${[header, ...lines].join("\r\n")}\r\n`), stdout: "pipe", stderr: "pipe" },
  );
  const [stdout, stderr, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  return { exitCode, output: stdout + stderr };
}

const listSchema = operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparisons.successResponses[200].schema;
const firmSchema = operatorFirmValueComparisonV1Operations.getOperatorFirmValueComparison.successResponses[200].schema;

describe("업체 값 비교 PostgreSQL 경계", () => {
  test("발행이 없다가 넣은 뒤에는 마지막 발행의 합계와 달별 수를 읽고, 틀린 입력은 아무것도 남기지 않는다", async () => {
    await database.withDatabase(async ({ owner, api, grafanaUrl }) => {
      const client = drizzle({ client: api });
      const read = new ReadFirmValueComparison(
        createUnitOfWork({ transaction: (work) => client.transaction((transaction) => work(transaction)) }),
        new DrizzleFirmValueComparisonReader(),
      );
      const list = async () => listSchema.parse(toFirmValueComparisonListResponse(await Effect.runPromise(read.list())));
      const firm = async (id: bigint) => firmSchema.parse(toFirmValueComparisonResponse(await Effect.runPromise(read.firm(id))));
      const builds = async () => (await owner.unsafe("select count(*)::int as amount from mart.firm_value_comparison_build"))[0]!.amount;

      expect(await list()).toEqual({ publication: null, firms: [] });
      expect(await firm(501n)).toEqual({ status: "not-published" });

      const first = await load(["501,2026-11,10,1,2,1.24", "501,2026-10,20,2,1,1.23", "502,2026-11,3,0,0,0.05"]);
      expect(first).toMatchObject({ exitCode: 0 });

      const publication = { fromMonth: "2026-10", throughMonth: "2026-11", computedAt: "2026-11-30T15:00:00Z" };
      expect(await list()).toEqual({
        publication,
        firms: [
          { supplierPartyId: "501", comparedBidCount: 30, actualAwardCount: 3, replayAwardCount: 3, expectedAwardCount: "2.5" },
          { supplierPartyId: "502", comparedBidCount: 3, actualAwardCount: 0, replayAwardCount: 0, expectedAwardCount: "0.1" },
        ],
      });
      // 합계는 반올림하지 않은 달 값을 더한 뒤 한 번 반올림하므로 달의 글을 더한 수(2.4)와 다르다.
      expect(await firm(501n)).toEqual({
        status: "compared",
        publication,
        total: { supplierPartyId: "501", comparedBidCount: 30, actualAwardCount: 3, replayAwardCount: 3, expectedAwardCount: "2.5" },
        months: [
          { month: "2026-10", comparedBidCount: 20, actualAwardCount: 2, replayAwardCount: 1, expectedAwardCount: "1.2" },
          { month: "2026-11", comparedBidCount: 10, actualAwardCount: 1, replayAwardCount: 2, expectedAwardCount: "1.2" },
        ],
      });
      expect(await firm(503n)).toEqual({ status: "no-comparable-notice", publication });

      const rejected: readonly (readonly [readonly string[], string])[] = [
        [["501,2026-11,10,1,2,1.0", "501,2026-11,10,1,2,1.0"], "중복"],
        [["501,2026-11,10,1,2,1.0", "999,2026-11,10,1,2,1.0"], "모르는 업체 번호"],
        [["501,2026-11,10,11,2,1.0"], "범위 위반"],
        [["501,2026-11,0,0,0,0"], "범위 위반"],
        [["501,2026-11,10,1,2,10.5"], "범위 위반"],
        [["501,2026-09,10,1,2,1.0"], "기간 밖의 달"],
        [["501,2026-11,10,1,,1.0"], "빈 칸"],
        [[], "입력에 줄이 없다"],
      ];
      for (const [lines, reason] of rejected) {
        const result = await load(lines);
        expect(result.exitCode).not.toBe(0);
        expect(result.output).toContain(reason);
      }
      expect(await builds()).toBe(1);

      expect((await load(["502,2026-11,5,1,1,1.0"])).exitCode).toBe(0);
      expect(await builds()).toBe(2);
      expect((await list()).firms.map((line) => line.supplierPartyId)).toEqual(["502"]);

      await owner.unsafe("delete from mart.firm_value_comparison_build where comparison_build_id = (select max(comparison_build_id) from mart.firm_value_comparison_build)");
      expect((await list()).firms.map((line) => line.supplierPartyId)).toEqual(["501", "502"]);

      const grafana = connectTestSql(grafanaUrl, { max: 1 });
      try {
        await expectDenied("대시보드 역할의 업체 값 비교 읽기", async () => await grafana.unsafe("select 1 from mart.firm_value_comparison"));
      } finally {
        await grafana.end({ timeout: 1 });
      }
    });
    await database.expectOwnedContainersCleanedUp();
  }, 180_000);
});
