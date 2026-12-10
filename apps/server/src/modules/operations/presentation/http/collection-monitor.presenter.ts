/** @module 책임: 수집 관제 record를 공개 응답(`CollectionBoardV1Response`·`CollectionSourceDetailV1Response`)으로 옮기는 presenter다(ADR 0045). */
import type {
  CollectionBoardV1Response,
  CollectionFailedTick,
  CollectionPublishedTick,
  CollectionSourceDetailV1Response,
  CollectionSourceSummary,
  CollectionTick,
  CollectionUnfinishedTick,
  MonitoringViolation,
} from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type {
  CollectionBoardRecord,
  CollectionFailedTickRecord,
  CollectionPublishedTickRecord,
  CollectionSourceDetailRecord,
  CollectionSourceSummaryRecord,
  CollectionTickRecord,
  CollectionUnfinishedTickRecord,
  MonitoringViolationRecord,
} from "../../application/collection-monitor-reader";

function text(instant: Temporal.Instant | null): string | null {
  return instant === null ? null : instant.toString();
}

function publishedTick(tick: CollectionPublishedTickRecord): CollectionPublishedTick {
  return {
    outcome: "published",
    workflowName: tick.workflowName,
    runIds: [...tick.runIds],
    startedAt: tick.startedAt.toString(),
    endedAt: tick.endedAt.toString(),
    publishedCount: tick.publishedCount,
    excludedCount: tick.excludedCount,
    expectedCount: tick.expectedCount,
    productive: tick.productive,
  };
}

function failedTick(tick: CollectionFailedTickRecord): CollectionFailedTick {
  return {
    outcome: "failed",
    workflowName: tick.workflowName,
    runIds: [...tick.runIds],
    startedAt: tick.startedAt.toString(),
    endedAt: tick.endedAt.toString(),
    failureCategory: tick.failureCategory,
  };
}

function unfinishedTick(tick: CollectionUnfinishedTickRecord): CollectionUnfinishedTick {
  return {
    outcome: "unfinished",
    workflowName: tick.workflowName,
    runIds: [...tick.runIds],
    startedAt: tick.startedAt.toString(),
    runStatus: tick.runStatus,
  };
}

function tick(record: CollectionTickRecord): CollectionTick {
  if (record.outcome === "published") return publishedTick(record);
  if (record.outcome === "failed") return failedTick(record);
  return unfinishedTick(record);
}

function summary(record: CollectionSourceSummaryRecord): CollectionSourceSummary {
  return {
    collectionSourceId: record.collectionSourceId.toString(),
    source: record.source,
    mode: record.mode,
    expectation: { ...record.expectation },
    inJudgeWindow: record.inJudgeWindow,
    lastTick: record.lastTick === null ? null : tick(record.lastTick),
    lastPublishedTick: record.lastPublishedTick === null ? null : publishedTick(record.lastPublishedTick),
    lastProductiveAt: text(record.lastProductiveAt),
    emptyPublishedRunsSinceProductive: record.emptyPublishedRunsSinceProductive,
    previousPublishedMedian: record.previousPublishedMedian,
    previousPublishedSampleSize: record.previousPublishedSampleSize,
    lastFailedTick: record.lastFailedTick === null ? null : failedTick(record.lastFailedTick),
    failedTicks7d: record.failedTicks7d,
    unfinishedTickCount: record.unfinishedTickCount,
    oldestUnfinishedTick: record.oldestUnfinishedTick === null ? null : unfinishedTick(record.oldestUnfinishedTick),
    unnamedUnfinishedRunCount: record.unnamedUnfinishedRunCount,
  };
}

function violation(record: MonitoringViolationRecord): MonitoringViolation {
  return {
    violationId: record.violationId.toString(),
    violationKey: record.violationKey,
    expectationKey: record.expectationKey,
    severity: record.severity,
    title: record.title,
    detail: record.detail,
    runbook: record.runbook,
    firstSeenAt: record.firstSeenAt.toString(),
    lastSeenAt: record.lastSeenAt.toString(),
    observation: record.observation,
    lastNotifiedAt: text(record.lastNotifiedAt),
  };
}

export function toCollectionBoardResponse(
  board: CollectionBoardRecord & { readonly observedAt: Temporal.Instant },
): CollectionBoardV1Response {
  return {
    observedAt: board.observedAt.toString(),
    sources: board.sources.map(summary),
    lastEvaluationAt: text(board.lastEvaluationAt),
    openViolationTotal: board.openViolationTotal,
    openViolations: board.openViolations.map(violation),
  };
}

export function toCollectionSourceDetailResponse(
  detail: CollectionSourceDetailRecord & { readonly observedAt: Temporal.Instant },
): CollectionSourceDetailV1Response {
  return {
    observedAt: detail.observedAt.toString(),
    summary: summary(detail.summary),
    ticks: detail.ticks.map(tick),
  };
}
