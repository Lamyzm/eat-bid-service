// docker 없이 Nest ingress만 세우고 운영자 수집 관제의 guard·계약 경로·응답 schema·404·503을 실제 HTTP로 확인한다(#574).
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorCollectionMonitorV1Operations } from "@eatbid/contracts";
import { canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type {
  CollectionMonitorReader,
  CollectionSourceSummaryRecord,
  MonitoringViolationRecord,
} from "../modules/operations/application/collection-monitor-reader";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
} as unknown as AccountRepository;

const now = Temporal.Instant.from("2026-12-10T07:41:00Z");

const summary: CollectionSourceSummaryRecord = {
  collectionSourceId: 1n,
  source: "eat",
  mode: "poll-open",
  expectation: {
    ruleVersion: "2026-12-10.1",
    evidence: "바뀐 공고만 가져와 0건이 정상",
    expectedIntervalMinutes: 10,
    minItems: 0,
    productiveStaleAfterMinutes: 45,
    productiveStaleMinRuns: 3,
    judgeWeekdaysOnly: true,
    judgeStartHour: 9,
    judgeEndHour: 16,
  },
  inJudgeWindow: true,
  lastTick: {
    outcome: "unfinished",
    workflowName: "eatbid-poll-open-1796888400",
    runIds: ["00000000-0000-4000-8000-000000000003"],
    startedAt: Temporal.Instant.from("2026-12-10T07:40:05Z"),
    runStatus: "running",
  },
  lastPublishedTick: {
    outcome: "published",
    workflowName: "eatbid-poll-open-1796887800",
    runIds: ["00000000-0000-4000-8000-000000000001", "00000000-0000-4000-8000-000000000002"],
    startedAt: Temporal.Instant.from("2026-12-10T07:30:01Z"),
    endedAt: Temporal.Instant.from("2026-12-10T07:31:06Z"),
    publishedCount: 3,
    excludedCount: 0,
    expectedCount: 3,
    productive: true,
  },
  lastProductiveAt: Temporal.Instant.from("2026-12-10T07:30:01Z"),
  emptyPublishedRunsSinceProductive: 0,
  previousPublishedMedian: canonicalDecimal("2.5", 1),
  previousPublishedSampleSize: 14,
  lastFailedTick: {
    outcome: "failed",
    workflowName: "eatbid-poll-open-1796800000",
    runIds: ["00000000-0000-4000-8000-000000000004"],
    startedAt: Temporal.Instant.from("2026-12-09T07:30:01Z"),
    endedAt: Temporal.Instant.from("2026-12-09T07:31:00Z"),
    failureCategory: "SOURCE_CONTRACT",
  },
  failedTicks7d: 1,
  unfinishedTickCount: 2,
  oldestUnfinishedTick: {
    outcome: "unfinished",
    workflowName: "eatbid-backfill-1796000000",
    runIds: ["00000000-0000-4000-8000-000000000005"],
    startedAt: Temporal.Instant.from("2026-10-14T01:00:00Z"),
    runStatus: "running",
  },
  unnamedUnfinishedRunCount: 267,
};

const violation: MonitoringViolationRecord = {
  violationId: 9_007_199_254_740_993n,
  violationKey: "productive-freshness:poll-open",
  expectationKey: "productive-freshness",
  severity: "critical",
  title: "정해진 시간대의 수집이 공고를 실제로 낸다",
  detail: "mode=poll-open",
  runbook: "docs/operations/collection-runbook.md#4",
  firstSeenAt: Temporal.Instant.from("2026-12-10T06:00:00Z"),
  lastSeenAt: Temporal.Instant.from("2026-12-10T07:30:00Z"),
  observation: "observed",
  lastNotifiedAt: Temporal.Instant.from("2026-12-10T07:00:00Z"),
};

interface Calls {
  readonly board: Temporal.Instant[];
  readonly source: (readonly [bigint, Temporal.Instant])[];
}

function reader(calls: Calls, options: { readonly fail?: boolean } = {}): CollectionMonitorReader {
  return {
    readBoard: async (observedAt) => {
      calls.board.push(observedAt);
      if (options.fail) throw new Error("connection refused");
      return { sources: [summary], lastEvaluationAt: Temporal.Instant.from("2026-12-10T07:40:00Z"), openViolationTotal: 3, openViolations: [violation] };
    },
    readSource: async (collectionSourceId, observedAt) => {
      calls.source.push([collectionSourceId, observedAt]);
      if (collectionSourceId !== 1n) return null;
      return { summary, ticks: [summary.lastTick!, summary.lastPublishedTick!, summary.lastFailedTick!] };
    },
  };
}

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly monitor: CollectionMonitorReader },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    clock: fixedClock(now),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: options.grants,
    collectionMonitorReader: options.monitor,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const operations = operatorCollectionMonitorV1Operations;
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };
const boardPath = operations.getCollectionBoard.buildPath({ path: undefined });
const detailPath = (collectionSourceId: string) => operations.getCollectionSourceDetail.buildPath({ path: { collectionSourceId } });

describe("운영자 수집 관제 HTTP 경계", () => {
  test("운영자 권한이 없으면 보드·상세 모두 403이고 원장을 읽지 않는다", async () => {
    const calls: Calls = { board: [], source: [] };
    await withServer({ grants: { hasActiveGrant: async () => false }, monitor: reader(calls) }, async (server) => {
      expect((await request(server).get(boardPath)).status).toBe(403);
      expect((await request(server).get(detailPath("1"))).status).toBe(403);
      expect(calls).toEqual({ board: [], source: [] });
    });
  });

  test("보드는 서버 관측 시각으로 읽고 모드 요약·평가기 마지막 회차·열린 위반을 계약대로 싣는다", async () => {
    const calls: Calls = { board: [], source: [] };
    await withServer({ grants: granted, monitor: reader(calls) }, async (server) => {
      const response = await request(server).get(boardPath);
      expect(response.status).toBe(200);
      expect(operations.getCollectionBoard.successResponses[200].schema.safeParse(response.body).success).toBe(true);
      expect(calls.board.map(String)).toEqual([now.toString()]);
      expect(response.body.observedAt).toBe("2026-12-10T07:41:00Z");
      expect(response.body.sources[0]).toMatchObject({
        collectionSourceId: "1",
        mode: "poll-open",
        lastTick: { outcome: "unfinished", startedAt: "2026-12-10T07:40:05Z", runStatus: "running" },
        lastPublishedTick: { outcome: "published", publishedCount: 3, productive: true },
        previousPublishedMedian: "2.5",
        lastFailedTick: { failureCategory: "SOURCE_CONTRACT" },
        unfinishedTickCount: 2,
        oldestUnfinishedTick: { workflowName: "eatbid-backfill-1796000000", runStatus: "running", startedAt: "2026-10-14T01:00:00Z" },
        unnamedUnfinishedRunCount: 267,
      });
      expect(response.body.sources[0].lastPublishedTick.runIds).toHaveLength(2);
      expect(response.body.lastEvaluationAt).toBe("2026-12-10T07:40:00Z");
      expect(response.body.openViolationTotal).toBe(3);
      expect(response.body.openViolations).toEqual([expect.objectContaining({
        violationId: "9007199254740993",
        severity: "critical",
      })]);
    });
  });

  test("상세는 숫자 경로로 모드 하나의 요약과 회차를 싣고 없는 번호는 404다", async () => {
    const calls: Calls = { board: [], source: [] };
    await withServer({ grants: granted, monitor: reader(calls) }, async (server) => {
      const response = await request(server).get(detailPath("1"));
      expect(response.status).toBe(200);
      expect(operations.getCollectionSourceDetail.successResponses[200].schema.safeParse(response.body).success).toBe(true);
      expect(response.body.ticks.map((tick: { outcome: string }) => tick.outcome)).toEqual(["unfinished", "published", "failed"]);
      expect((await request(server).get(detailPath("2"))).status).toBe(404);
      expect((await request(server).get("/api/v1/operator/collection-sources/poll-open")).status).toBe(400);
      expect(calls.source.map(([id]) => id)).toEqual([1n, 2n]);
    });
  });

  test("원장을 읽지 못하면 503이고 원인을 본문에 싣지 않는다", async () => {
    await withServer({ grants: granted, monitor: reader({ board: [], source: [] }, { fail: true }) }, async (server) => {
      const response = await request(server).get(boardPath);
      expect(response.status).toBe(503);
      expect(JSON.stringify(response.body)).not.toContain("connection refused");
    });
  });
});
