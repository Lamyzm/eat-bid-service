import { describe, expect, test } from "bun:test";

import { operatorCollectionMonitorV1Operations } from "./collection-monitor.operations";

const board = operatorCollectionMonitorV1Operations.getCollectionBoard;
const detail = operatorCollectionMonitorV1Operations.getCollectionSourceDetail;

const expectation = {
  ruleVersion: "2026-12-10.1",
  evidence: "바뀐 공고만 가져와 0건이 정상",
  expectedIntervalMinutes: 10,
  minItems: 0,
  productiveStaleAfterMinutes: 45,
  productiveStaleMinRuns: 3,
  judgeWeekdaysOnly: true,
  judgeStartHour: 9,
  judgeEndHour: 16,
};

const summary = {
  collectionSourceId: "1",
  source: "eat",
  mode: "poll-open",
  expectation,
  inJudgeWindow: true,
  lastTick: {
    outcome: "published",
    workflowName: "eatbid-poll-open-1796887800",
    runIds: ["f80e33c6-6262-5e93-bfda-df3f968b04cf"],
    startedAt: "2026-12-10T07:30:01Z",
    endedAt: "2026-12-10T07:31:06Z",
    publishedCount: 3,
    excludedCount: 0,
    expectedCount: 3,
    productive: true,
  },
  lastPublishedTick: null,
  lastProductiveAt: "2026-12-10T07:30:01Z",
  emptyPublishedRunsSinceProductive: 0,
  previousPublishedMedian: "2.5",
  previousPublishedSampleSize: 14,
  lastFailedTick: null,
  failedTicks7d: 0,
  unfinishedTickCount: 0,
  oldestUnfinishedTick: null,
  unnamedUnfinishedRunCount: 0,
};

const boardBase = { observedAt: "2026-12-10T07:41:00Z", lastEvaluationAt: null, openViolationTotal: 0, openViolations: [] };

describe("운영자 수집 관제 계약", () => {
  test("보드와 모드 상세는 operator resource 아래 숫자 ID 경로에 산다", () => {
    expect(board.path).toBe("/api/v1/operator/collection-sources");
    expect(detail.path).toBe("/api/v1/operator/collection-sources/{collectionSourceId}");
    expect(detail.pathSchema.safeParse({ collectionSourceId: "poll-open" }).success).toBe(false);
    expect(detail.pathSchema.safeParse({ collectionSourceId: "3" }).success).toBe(true);
  });

  test("보드 응답은 모드 요약과 열린 위반을 함께 싣는다", () => {
    const parsed = board.successResponses[200].schema.safeParse({
      observedAt: "2026-12-10T07:41:00Z",
      sources: [summary],
      lastEvaluationAt: "2026-12-10T07:33:00Z",
      openViolationTotal: 0,
      openViolations: [],
    });
    expect(parsed.success).toBe(true);
  });

  test("끝 기록이 없는 회차는 건수도 끝 시각도 싣지 않는다", () => {
    const unfinished = {
      outcome: "unfinished",
      workflowName: null,
      runIds: ["75dbf63c-0000-4000-8000-000000000001"],
      startedAt: "2026-12-10T07:40:05Z",
      runStatus: "validated",
    };
    const withCount = { ...unfinished, publishedCount: 0 };
    const schema = board.successResponses[200].schema;
    expect(schema.safeParse({ ...boardBase, sources: [{ ...summary, lastTick: unfinished }] }).success)
      .toBe(true);
    expect(schema.safeParse({ ...boardBase, sources: [{ ...summary, lastTick: withCount }] }).success)
      .toBe(false);
  });

  test("최근 실패 칸에는 실패한 회차만 들어간다", () => {
    const schema = board.successResponses[200].schema;
    const base = boardBase;
    expect(schema.safeParse({ ...base, sources: [{ ...summary, lastFailedTick: summary.lastTick }] }).success).toBe(false);
    expect(schema.safeParse({
      ...base,
      sources: [{
        ...summary,
        lastFailedTick: {
          outcome: "failed",
          workflowName: "eatbid-poll-open-1",
          runIds: ["ccd4ef23-7c9e-4107-a389-f79dc8d69913"],
          startedAt: "2026-12-09T01:00:00Z",
          endedAt: "2026-12-09T01:01:00Z",
          failureCategory: "SOURCE_CONTRACT",
        },
      }],
    }).success).toBe(true);
  });

  test("판정 창 시각은 0~23시만 받는다", () => {
    const schema = board.successResponses[200].schema;
    const bad = { ...summary, expectation: { ...expectation, judgeEndHour: 24 } };
    expect(schema.safeParse({ ...boardBase, sources: [bad] }).success).toBe(false);
  });

  test("상세는 없는 모드를 404로 알린다", () => {
    expect(detail.problemResponses[404]).toBeDefined();
  });
});
